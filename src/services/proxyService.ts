import fs from 'fs/promises';
import nodemailer from 'nodemailer';
import type { IMessage, ITarget } from '../types.d.ts';
import { validateTarget } from '../utilities/validators.js';
import { ProxyError, ValidationError } from '../utilities/errors.js';
import logger from '../utilities/logger.js';
import config from '../utilities/config.js';


interface ITargetCacheItem {
  expires: number;
  target: ITarget;
}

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
    logger.debug("Target parsed");
    target = validateTarget(host_conf);
    logger.debug("Target validated");
    targetCache.set(host, { expires: Date.now() + config.cache_time * 60_000, target });
    logger.debug("Cache updated");
  } else logger.debug(`Cache hit for target ${host} expires at ${cacheItem.expires}`);

  return target!;
}


function composeSubject (message: IMessage, target: ITarget) : string {
  if (!message.category && !message.subject) {
    throw new ValidationError(
      "Message must have either a subject or category or both",
      400,
      "Invalid request"
    );
  }

  logger.debug("Parsing message subject with values: ");
  logger.debug("message.subject: " + message.subject);
  logger.debug("message.category: " + message.category);
  logger.debug("message.category: " + message.sender);
  logger.debug("target.subject_prefix: " + target.subject_prefix);
  logger.debug("message.category: " + message.category);
  logger.debug("message.category: " + message.sender);

  const subject_content: string[] = [];
  if (target.subject_prefix)
    subject_content.push("[" + target.subject_prefix + "]");

  subject_content.push(message.sender + ":");
  if (message.category)
    subject_content.push(message.category);
  if (message.subject)
    subject_content.push(message.subject);

  const subject = subject_content.join(" ");
  logger.debug("Composed subject: " + subject);
  return subject;
}


function composeMessage (message: IMessage): string {
  if (!message.message && message.formdata.length === 0) {
    throw new ValidationError(
      "Message must have either a subject or category or both",
      400,
      "Invalid request"
    );
  }

  logger.debug("Parsing message content with values: ");
  logger.debug("message.sender: " + message.sender);
  logger.debug("message.email: " + message.email);
  logger.debug("message.message: " + message.message);
  logger.debug("message.formdata:");
  message.formdata.forEach(r => logger.debug(`> ${r.label}: ${r.value}`));

  const messageContent: string[] = [];
  messageContent.push(
    `FROM: ${message.sender} (${message.email})\n` +
    `SUBJECT: ${message.subject ?? "No subject"}\n` +
    `CATEGORY: ${message.category ?? "Not specified"}`
  );

  if (message.message)
    messageContent.push(message.message);

  const formdata = message.formdata.map(r => `${r.label}:\t${r.value}`).join("\n");
  if (formdata.length > 0)
    messageContent.push(formdata);

  const composedMessage = messageContent.join("\n\n");
  logger.debug("Composed message:\n" + composedMessage);
  return composedMessage;
}


export async function deliverMessage (host: string, message: IMessage) {
  const target = await loadTarget(host);
  logger.debug(`Target ${target.smtp_addr} loaded`);

  if (target.categories.length > 0 &&
    (!message.category || !target.categories.includes(message.category)))
    throw new ValidationError("Invalid message category", 400, "Invalid message category");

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
  } catch (err) {
    throw new ProxyError(`SMTP transport verification failed: ${String(err)}`, 500);
  }

  try {
    logger.debug("Sending mail via transport");
    const response = await transport.sendMail({
      from: `"${target.smtp_user}" <${target.smtp_addr}>`,
      to: target.recipient,
      subject: composeSubject(message, target),
      text: composeMessage(message),
      replyTo: target.populate_reply ? `"${ message.sender }" <${ message.email }>` : undefined 
    });
    logger.debug(`Tried to send message: ${response.response}`);
  } catch (err) {
    logger.error("Message delivery failed: " + String(err));
    throw new ProxyError(String(err), 500, "Message delivery failed");
  }
}
