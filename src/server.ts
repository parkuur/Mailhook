import express, { NextFunction, type Request, type Response } from 'express';
import { deliverMessage } from './services/proxyService.js';
import { validateMessage } from './utilities/validators.js';
import { ProxyError } from './utilities/errors.js';
import errorHandler from './middleware/errorHandler.js';
import { IResponseOutput } from './types.js';
import logger from './utilities/logger.js';
import config from './utilities/config.js';
import cors from 'cors';
import rateLimit from 'express-rate-limit';

const app = express();
app.use(cors());
app.use(rateLimit({ windowMs: 600000, max: 10 }));
app.use(express.json());
app.post('/', async (req: Request, res: Response, next: NextFunction) => {
  const { host } = req.headers;
  logger.debug(`Received message for host '${host}'`);

  if (!(typeof host === 'string'))
    throw new ProxyError("Host header is missing", 400, "Invalid request");
  logger.debug(`Message host header verified`);

  const message = validateMessage(req.body);
  logger.debug(`Message validated`);
  await deliverMessage(host, message);
  logger.debug(`Message delivered`);

  const output: IResponseOutput = {
    result: "accepted",
    message: "Message delivered"
  };
  res.status(200).json(output);
  logger.debug("Responded with code 200");
});

app.use(errorHandler);
app.listen(config.port, async () => {
  logger.info(`Mailhook listening on port ${config.port}`);
  if (config.outbound_ping_url) {
    try {
      const response = await fetch(config.outbound_ping_url);
      logger.debug(`Outbound connections tested resulting in ${response.status} code`);
    } catch (err) {
      logger.error("Outbound connection test failed: " + String(err));
    }
  } else {
    logger.debug("Outbound connection test skipped");
  }
});
