import winston, { type Logger, format } from "winston";
import config from "./config.js";


const { combine, timestamp, json, printf } = format;


const logFinalizer = {
  json: () => json(),
  plain: () => printf((opt) => `${opt.timestamp} [${opt.level.toUpperCase()}]: ${opt.message}`),
}


export function configureLogger (): Logger {
  const target = (
    config.log_target === "console" ? new winston.transports.Console() :
    new winston.transports.File({ filename: config.log_target })
  );

  return winston.createLogger({
    level: config.log_level,
    format: combine(
      timestamp(),
      logFinalizer[config.log_format](),
    ),
    transports: [ target ],
  });
}


const logger = configureLogger();
export default logger;
