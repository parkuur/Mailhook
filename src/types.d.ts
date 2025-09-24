export interface IMessage {
  email: string;
  sender: string;
  subject?: string;
  message?: string;
  category?: string;
  formdata: {
    label: string;
    value: number | string | boolean | undefined;
  }[];
}

export interface IEmail {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  body: string;
}

export interface ITarget {
  origin: string;

  smtp_user: string;
  smtp_addr: string;
  smtp_pass: string;
  smtp_host: string;
  smtp_port: number;
  smtp_smtps: boolean;

  recipient: string,
  populate_reply: boolean,
  categories: string[],
  subject_prefix?: string,
}

export interface ITargetCacheItem {
  expires: number;
  target: ITarget;
}

export interface ICachedEmail {
  target: ITarget;
  email: IEmail;
  attempts: number;
}

export type DeliveryOutcome = "accepted" | "queued" | "rejected";

export interface IResponseOutput {
  result: "accepted" | "rejected";
  message: string;
  code?: number;
  detail?: string;
}
