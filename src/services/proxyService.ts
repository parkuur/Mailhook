import fs from 'fs/promises';
import nodemailer from 'nodemailer';
import type { IEmail, IMessage, ITarget, ITargetCacheItem } from '../types.d.ts';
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


async function attemptDelivery (
  target: ITarget,
  email: IEmail,
  file: string,
  attempt: number = 1
) {
  const reTarget = await loadTarget(target.origin);

  logger.debug("Configuring transport");
  const transport = nodemailer.createTransport({
    auth: {
      user: reTarget.smtp_addr,
      pass: reTarget.smtp_pass
    },
    host: reTarget.smtp_host,
    port: reTarget.smtp_port,
    secure: reTarget.smtp_smtps,
    connectionTimeout: config.smtp_timeouts.connection * 1000,
    greetingTimeout: config.smtp_timeouts.greeting * 1000,
    socketTimeout: config.smtp_timeouts.socket * 1000,
    dnsTimeout: config.smtp_timeouts.dns * 1000
  });

  try {
    if (await transport.verify())
      logger.debug("SMTP transport verification passed");
    logger.debug("Sending mail via transport");
    const { body: text, ...emailData } = email;
    const response = await transport.sendMail({ ...emailData, text });
    if (response.response.startsWith('4'))
      throw "Message delivery has temporarily failed: " + response.response;
    logger.info("A message delivery was concluded: " + response.response);
    await fs.rm(file);
  } catch (err) {
    if (attempt < config.max_retries) {
      logger.error(`Message delivery attempt ${attempt}/${config.max_retries} failed: ` + String(err));
      setTimeout(() => attemptDelivery(target, email, file, attempt + 1), config.retry_time * 60000);
    } else {
      logger.error(`Message delivery has failed and will no longer be retried: ` + String(err));
    }
  }
}


async function sendEmail (target: ITarget, email: IEmail) {
  const now = new Date();
  const file = config.queue_dir + (
    `${now.getFullYear()}${now.getMonth()}${now.getDate()}_` +
    `${now.getHours()}${now.getMinutes()}${now.getSeconds()}_` +
    `${now.getMilliseconds()}_${Math.floor(100 * Math.random())}`
  ) + ".json";
  await fs.writeFile(
    file,
    JSON.stringify({ ...email, origin: target.origin }),
    { encoding: 'utf-8' }
  );
  logger.debug("Message backed up pending delivery");
  attemptDelivery(target, email, file);
}


export async function deliverMessage (host: string, message: IMessage) {
  const target = await loadTarget(host);
  logger.debug(`Target ${target.smtp_addr} loaded`);

  if (target.categories.length > 0 &&
    (!message.category || !target.categories.includes(message.category)))
    throw new ValidationError("Invalid message category", 400, "Invalid message category");
  sendEmail(target, composeEmail(message, target));
}
