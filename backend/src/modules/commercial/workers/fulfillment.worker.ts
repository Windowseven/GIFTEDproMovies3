import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { ENVIRONMENT_CONFIG } from "../../../config/tokens.js";
import type { EnvironmentConfig } from "../../../config/environment.js";
import { FulfillmentService } from "../fulfillment.service.js";

export interface FulfillmentCycleResult {
  readonly processed: number;
  readonly completed: number;
  readonly failedRetryable: number;
  readonly failedTerminal: number;
  readonly errors: number;
}

@Injectable()
export class FulfillmentWorker
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(FulfillmentWorker.name);
  private readonly workerId: string;
  private readonly pollIntervalMs: number;
  private readonly batchSize: number;
  private readonly maxAttempts: number;
  private readonly isWorkerEnabled: boolean;

  private pollTimer: NodeJS.Timeout | null = null;
  private isProcessing = false;
  private isShuttingDown = false;

  constructor(
    private readonly fulfillmentService: FulfillmentService,
    @Optional()
    @Inject(ENVIRONMENT_CONFIG)
    config?: EnvironmentConfig,
  ) {
    this.workerId = `fulfillment-worker-${randomUUID().slice(0, 8)}`;
    this.pollIntervalMs = config?.fulfillmentWorkerPollIntervalMs ?? 2000;
    this.batchSize = config?.fulfillmentWorkerBatchSize ?? 10;
    this.maxAttempts = config?.fulfillmentWorkerMaxAttempts ?? 3;
    this.isWorkerEnabled =
      config?.fulfillmentWorkerEnabled ??
      (config?.appEnvironment !== undefined
        ? config.appEnvironment !== "test"
        : false);
  }

  onApplicationBootstrap(): void {
    if (!this.isWorkerEnabled) {
      this.logger.log("FulfillmentWorker: background polling is disabled");
      return;
    }

    this.logger.log(
      {
        workerId: this.workerId,
        pollIntervalMs: this.pollIntervalMs,
        batchSize: this.batchSize,
        maxAttempts: this.maxAttempts,
      },
      "FulfillmentWorker: starting background fulfillment worker",
    );

    this.scheduleNextPoll();
  }

  async onApplicationShutdown(): Promise<void> {
    this.isShuttingDown = true;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }

    let waitCount = 0;
    while (this.isProcessing && waitCount < 25) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      waitCount++;
    }
  }

  private scheduleNextPoll(): void {
    if (this.isShuttingDown) return;
    this.pollTimer = setTimeout(async () => {
      try {
        await this.processPendingBatchOnce();
      } catch (err: unknown) {
        this.logger.error(
          { errorMessage: err instanceof Error ? err.message : "Unknown error" },
          "FulfillmentWorker: unhandled error in polling loop",
        );
      } finally {
        this.scheduleNextPoll();
      }
    }, this.pollIntervalMs);
  }

  async processPendingBatchOnce(
    options: { overrideBatchSize?: number; overrideMaxAttempts?: number } = {},
  ): Promise<FulfillmentCycleResult> {
    if (this.isProcessing) {
      return {
        processed: 0,
        completed: 0,
        failedRetryable: 0,
        failedTerminal: 0,
        errors: 0,
      };
    }

    this.isProcessing = true;
    let processed = 0;
    let completed = 0;
    let failedRetryable = 0;
    let failedTerminal = 0;
    let errors = 0;

    const limit = options.overrideBatchSize ?? this.batchSize;
    const maxAttempts = options.overrideMaxAttempts ?? this.maxAttempts;

    try {
      for (let i = 0; i < limit; i++) {
        if (this.isShuttingDown) break;
        try {
          const result = await this.fulfillmentService.processNextPendingFulfillment(
            maxAttempts,
          );
          if (!result) {
            break;
          }
          processed++;
          if (result.status === "COMPLETED") {
            completed++;
          } else if (result.status === "FAILED_RETRYABLE") {
            failedRetryable++;
          } else if (result.status === "FAILED_TERMINAL") {
            failedTerminal++;
          }
        } catch (err: unknown) {
          errors++;
          this.logger.error(
            {
              workerId: this.workerId,
              errorMessage: err instanceof Error ? err.message : "Unknown error",
            },
            "FulfillmentWorker: failed to process claimed fulfillment",
          );
        }
      }

      return {
        processed,
        completed,
        failedRetryable,
        failedTerminal,
        errors,
      };
    } finally {
      this.isProcessing = false;
    }
  }
}
