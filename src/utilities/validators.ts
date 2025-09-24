import * as z from "zod";
import { IMessage, ITarget } from "../types.js";
import { ProxyError, ValidationError } from "./errors.js";


const targetValidator = z.object({
  origin: z.string(),

  smtp_user: z.string().regex(/^[A-Za-zÀ-ÖØ-öø-ʯ]+(('| |-)[A-Za-zÀ-ÖØ-öø-ʯ]+)*$/).min(1).max(100),
  smtp_addr: z.email(),
  smtp_pass: z.string(),
  smtp_host: z.hostname(),
  smtp_port: z.int().min(1).max(65535).optional(),
  smtp_smtps: z.boolean().default(true),

  recipient: z.email(),
  subject_prefix: z.string().max(30).optional(),
  populate_reply: z.boolean().default(false),
  categories: z.array(z.string()).default([]),
});

export function validateTarget(data: any): ITarget {
  try {
    const targetInput = targetValidator.parse(data);
    const target: ITarget = {
      origin: targetInput.origin,
      smtp_user: targetInput.smtp_user,
      smtp_addr: targetInput.smtp_addr,
      smtp_pass: targetInput.smtp_pass,
      smtp_host: targetInput.smtp_host,
      smtp_port: !targetInput.smtp_port ?
        targetInput.smtp_smtps ? 465 : 587 : targetInput.smtp_port,
      smtp_smtps: targetInput.smtp_smtps,
      recipient: targetInput.recipient,
      populate_reply: targetInput.populate_reply,
      categories: targetInput.categories
    };
    if (targetInput.subject_prefix)
      target.subject_prefix = targetInput.subject_prefix;
    return target;
  } catch (err) {
    if (err instanceof z.ZodError)
      throw new ValidationError(err, 500, "Invalid request content");
    else
      throw err;
  }
}


const messageValidator = z.object({
  email: z.email(),
  sender: z.string().regex(/^[A-Za-zÀ-ÖØ-öø-ʯ]+(('| |-)[A-Za-zÀ-ÖØ-öø-ʯ]+)*$/).min(1).max(100),
  subject: z.string().max(60).optional(),
  message: z.string().max(1000).optional(),
  category: z.string().max(32).optional(),
  formdata: z.array(
    z.object({
      label: z.string().min(3).max(30),
      value: z.union([
        z.number(),
        z.string().max(1000),
        z.boolean(),
        z.undefined()
      ])
    })
  ).default([]),
});

export function validateMessage (data: any): IMessage {
  try {
    const messageInput = messageValidator.parse(data);
    const message: IMessage = {
      email: messageInput.email,
      sender: messageInput.sender,
      formdata: messageInput.formdata
    };
    if (messageInput.subject)
      message.subject = messageInput.subject;
    if (messageInput.message)
      message.message = messageInput.message;
    if (messageInput.category)
      message.category = messageInput.category;
    return message;
  } catch (err) {
    if (err instanceof z.ZodError)
      throw new ValidationError(err, 400, "Invalid request content");
    else
      throw err;
  }
}
