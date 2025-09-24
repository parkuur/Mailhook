import fs from 'fs/promises';
import nodemailer from 'nodemailer';
import type { DeliveryOutcome, IEmail, IMessage, ITarget, ITargetCacheItem } from '../types.d.ts';
import { validateTarget } from '../utilities/validators.js';
import { ProxyError, ValidationError } from '../utilities/errors.js';
import logger from '../utilities/logger.js';
import config from '../utilities/config.js';
import composeEmail from '../utilities/composer.js';

const targetCache = new Map<string, ITargetCacheItem>();


async function loadTarget (host: string): Promise<ITarget> {
  let cacheItem: ITargetCacheItem | undefined = targetCache.get(host);
  let target = cacheItem?.target;

  if (!cacheItem || cacheItem.expires < Date.now()) {
    logger.debug(`Cache miss for target ${host} expired at ${cacheItem?.expires}`);
    let host_data: string;
    try {
      logger.debug(`Loading host data from file ${config.targets_dir + host}.json`);
      host_data = await fs.readFile(
        config.targets_dir + host + '.json',
        { encoding: 'utf-8' }
      );
      logger.debug("Target loaded");
    } catch (err) {
      if (err instanceof Error)
        throw new ProxyError(
          err.name + " " + err.message,
          400,
          "Invalid target host",
        );
      else
        throw err;
    }

    const host_conf = JSON.parse(host_data);
    logger.debug("Target parsed: " + host_data);
    target = validateTarget({ ...host_conf, origin: host });
    logger.debug("Target validated");
    targetCache.set(host, { expires: Date.now() + config.cache_time * 60_000, target });
    logger.debug("Cache updated");
  } else logger.debug(`Cache hit for target ${host} expires at ${cacheItem.expires}`);

  return target!;
}


async function attemptResend (
  target: ITarget,
  email: IEmail,
  file: string,
  attempt: number
) {
  const revisedTarget = await loadTarget(target.origin);
  try {
    const res = await sendEmail(revisedTarget, email);
    if (res.startsWith('4'))
      throw "Received response " + res;
    await fs.rm(file);
  } catch (err) {
    if (attempt > config.max_retries) {
      logger.error(`Message resend has failed ${attempt}/${config.max_retries} times: `
        + String(err));
      return;
    }
    logger.error(`Message resend ${attempt}/${config.max_retries} failed: ` + String(err));
    setTimeout(() => attemptResend(revisedTarget, email, file, attempt + 1), config.retry_time * 60000);
  }
}


async function pushForResend (target: ITarget, email: IEmail) {
  const now = new Date();
  const file = config.queue_dir + (
    `${now.getFullYear()}${now.getMonth()}${now.getDate()}_` +
    `${now.getHours()}${now.getMinutes()}${now.getSeconds()}_` +
    `${now.getMilliseconds()}_${Math.floor(100 * Math.random())}`
  ) + ".json";
  await fs.writeFile(
    file,
    JSON.stringify({
      ...email,
      host: target.smtp_host
    }),
    { encoding: 'utf-8' }
  );
  setTimeout(() => attemptResend(target, email, file, 1), config.retry_time * 60000);
}


async function sendEmail (target: ITarget, email: IEmail): Promise<string> {
  logger.debug("Configuring transport");
  const transport = nodemailer.createTransport({
    auth: {
      user: target.smtp_addr,
      pass: target.smtp_pass
    },
    host: target.smtp_host,
    port: target.smtp_port,
    secure: target.smtp_smtps,
    connectionTimeout: config.smtp_timeouts.connection * 1000,
    greetingTimeout: config.smtp_timeouts.greeting * 1000,
    socketTimeout: config.smtp_timeouts.socket * 1000,
    dnsTimeout: config.smtp_timeouts.dns * 1000
  });

  try {
    if (await transport.verify())
      logger.debug("SMTP transport verification passed");
    logger.debug("Sending mail via transport");
    const response = await transport.sendMail(email);
    logger.debug(`Tried to send message: ${response.response}`);
    return response.response;
  } catch (err) {
    throw new ProxyError(`SMTP delivery failed: ${String(err)}`, 500);
  }
}


export async function deliverMessage (host: string, message: IMessage): Promise<DeliveryOutcome> {
  const target = await loadTarget(host);
  logger.debug(`Target ${target.smtp_addr} loaded`);

  if (target.categories.length > 0 &&
    (!message.category || !target.categories.includes(message.category)))
    throw new ValidationError("Invalid message category", 400, "Invalid message category");
  const email = composeEmail(message, target);

  try {
    const code = await sendEmail(target, email);
    if (code.startsWith('4'))
      throw "Received response " + code;
    return code.startsWith('5') ? 'rejected' : 'accepted';
  } catch (err) {
    logger.error("Message delivery failed: " + String(err));
    pushForResend(target, email);
    return 'queued';
  }
}
