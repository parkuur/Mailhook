import type { IEmail, IMessage, ITarget } from '../types.d.ts';
import { ValidationError } from '../utilities/errors.js';
import logger from '../utilities/logger.js';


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


function composeBody (message: IMessage): string {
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

  const composedBody = messageContent.join("\n\n");
  logger.debug("Composed message body:\n" + composedBody);
  return composedBody;
}


export default function composeEmail (message: IMessage, target: ITarget): IEmail {
  const newEmail: IEmail = {
    from: `"${target.smtp_user}" <${target.smtp_addr}>`,
    to: target.recipient,
    subject: composeSubject(message, target),
    body: composeBody(message)
  };
  if (target.populate_reply)
    newEmail.replyTo = `"${ message.sender }" <${ message.email }>`;
  return newEmail;
}
