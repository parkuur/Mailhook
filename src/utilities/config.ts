import dotenv from 'dotenv';


type LogLevelType = "error" | "warn" | "info" | "debug";
type LogFormatType = "json" | "plain";


interface IConfig {
  targets_dir: string;
  queue_dir: string;
  port: number;
  cache_time: number;
  retry_time: number;
  max_retries: number;
  log_level: LogLevelType;
  log_format: LogFormatType;
  log_target: "console" | string;
  publish_errors: boolean;
  outbound_ping_url: string | undefined;
  smtp_timeouts: {
    connection: number,
    greeting: number,
    socket: number,
    dns: number
  }
}


function isLogLevel (value: any): value is LogLevelType {
  return typeof value === 'string'
    && ["error", "warn", "info", "debug"].includes(value);
}


function isLogFormat (value: any): value is LogFormatType {
  return typeof value === 'string'
    && ["json", "plain"].includes(value);
}


function loadConfig (): IConfig {
  dotenv.config();

  const log_level = (process.env.MAILHOOK_LOGLEVEL ?? 'info').toLowerCase();
  if (!isLogLevel(log_level)) 
    throw new Error("Invalid configuration option for log level");
  const log_format = (process.env.MAILHOOK_LOGFORMAT ?? "plain").toLowerCase();
  if (!isLogFormat(log_format))
    throw new Error("Invalid configuration option for log format");

  return {
    targets_dir: process.env.MAILHOOK_TARGETS ?? './targets/',
    queue_dir: process.env.MAILHOOK_QUEUE ?? './queue/',
    port: Number(process.env.MAILHOOK_PORT ?? 3000),
    cache_time: Number(process.env.MAILHOOK_CACHETIME ?? 60),
    retry_time: Number(process.env.MAILHOOK_RETRYTIME ?? 15),
    max_retries: Number(process.env.MAILHOOK_MAXRETRIES ?? 100),
    log_target: (process.env.MAILHOOK_LOGTARGET ?? "console").toLowerCase(),
    log_level,
    log_format,
    publish_errors: process.env.MAILHOOK_PUBERRORS === 'yes',
    outbound_ping_url: process.env.MAILHOOK_PINGURL,
    smtp_timeouts: {
      connection: Number(process.env.MAILHOOK_SMTP_CONNECT ?? 120),
      greeting: Number(process.env.MAILHOOK_SMTP_GREET ?? 30),
      socket: Number(process.env.MAILHOOK_SMTP_SOCK ?? 600),
      dns: Number(process.env.MAILHOOK_SMTP_DNS ?? 30)
    }
  }
}

const config = loadConfig();
export default config;
