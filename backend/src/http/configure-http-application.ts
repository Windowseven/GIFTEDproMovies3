import { BadRequestException, ValidationPipe, RequestMethod } from "@nestjs/common";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import type { FastifyRequest } from "fastify";
import { Readable } from "node:stream";
import { ValidationError } from "class-validator";
import { SuccessEnvelopeInterceptor } from "./success-envelope.interceptor.js";

export type RawBodyFastifyRequest = FastifyRequest & {
  rawBody?: string;
};

export function configureHttpApplication(
  app: NestFastifyApplication,
): void {
  const fastify = app.getHttpAdapter().getInstance();
  fastify.addHook("preParsing", async (request, _reply, payload) => {
    if (!request.url.includes("/webhooks/")) {
      return payload;
    }

    const chunks: Buffer[] = [];
    for await (const chunk of payload) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const rawBuffer = Buffer.concat(chunks);
    (request as RawBodyFastifyRequest).rawBody = rawBuffer.toString("utf8");
    return Readable.from([rawBuffer]);
  });

  app.setGlobalPrefix("api/v1", {
    exclude: [
      { path: "health/live", method: RequestMethod.GET },
      { path: "health/ready", method: RequestMethod.GET },
    ],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      transformOptions: { enableImplicitConversion: false },
      exceptionFactory: (errors: ValidationError[]): BadRequestException =>
        new BadRequestException({
          validationErrors: errors.map((error) => ({
            field: error.property,
            messages: Object.values(error.constraints ?? {}),
          })),
        }),
    }),
  );
  app.useGlobalInterceptors(new SuccessEnvelopeInterceptor());
}
