import type { NextFunction, Request, Response } from 'express';
import { ProxyError } from '../utilities/errors.js';
import { IResponseOutput } from '../types.js';
import logger from '../utilities/logger.js';
import config from '../utilities/config.js';


export default function (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (err instanceof ProxyError) {
    const output: IResponseOutput = {
      result: "rejected",
      code: err.code,
      message: err.public_message ?? "Unhandled exception",
    };
    if (config.publish_errors)
      output.detail = err.message;
    res.status(err.code).json(output);
    if (err.code >= 500)
      logger.error("Internal error: " + err.name + " " + err.message);
    else
      logger.debug("Client error: " + err.name + " " + err.message);
  } else {
    const output: IResponseOutput = {
      result: "rejected",
      code: 500,
      message: "Internal server error"
    };
    if (config.publish_errors)
      output.detail = err.name + " " + err.message;
    logger.error("Internal error: " + err.name + " " + err.message);
    res.status(500).json(output);
  }
}
