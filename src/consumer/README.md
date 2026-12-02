# Queue consumer

The consumer is a separate Nest application context started with:

```bash
npm run start:consumer:dev
```

It runs Kafka handlers outside the API process and exposes only `GET /health` on
`QUEUE_CONSUMER_PORT`. Handlers are thin adapters: they validate the message, call an existing
service, and return `SUCCESS`, `RETRY`, or `FAILED`.

The base ships with no handlers — `handlerTypes` is empty and the consumer starts healthy with
zero subscriptions.

## Add a handler

1. Export the service from its feature module, then import that module in
   `consumer.module.ts`. The feature module stays unaware that a queue drives it.
2. Add the topic and its dead-letter topic to `KAFKA_TOPICS` in
   `src/shared/constants/kafka.constant.ts`. Names there are un-prefixed; the provider
   prepends `KAFKA_TOPIC_PREFIX`.
3. Create a handler in `handlers/` implementing `QueueConsumerHandler`. It belongs here,
   not in the feature folder, because it is a transport adapter:

```ts
@Injectable()
export class ReportExportHandler implements QueueConsumerHandler {
  readonly name = 'report-export';

  readonly subscription = {
    topic: KAFKA_TOPICS.REPORT_EXPORT_REQUESTED,
    groupId: 'report-export',
    deadLetterTopic: KAFKA_TOPICS.REPORT_EXPORT_DEAD_LETTER,
    maxAttempts: 3,
    retryDelayMs: 1_000,
  };

  constructor(private readonly reportExportService: ReportExportService) {}

  async handle(message: ConsumedMessage<unknown>): Promise<MessageHandlerResult> {
    const payload = ReportExportPayload.safeParse(message.message.payload);

    if (!payload.success) {
      return MessageHandlerResult.FAILED;
    }

    try {
      await this.reportExportService.export(payload.data.reportId);

      return MessageHandlerResult.SUCCESS;
    } catch {
      return MessageHandlerResult.RETRY;
    }
  }
}
```

4. Add the handler class to `handlerTypes` in `consumer.module.ts`. The consumer health
   response lists every registered handler.

```ts
const handlerTypes: Type<QueueConsumerHandler>[] = [ReportExportHandler];

@Module({
  imports: [SharedModule, ReportExportModule],
  providers: [
    ...handlerTypes,
    ConsumerService,
    {
      provide: QUEUE_CONSUMER_HANDLERS,
      inject: handlerTypes,
      useFactory: (...handlers: QueueConsumerHandler[]) => handlers,
    },
  ],
})
export class ConsumerModule {}
```

Use `FAILED` for permanently invalid messages. Throw or return `RETRY` for transient failures so
the Kafka provider can retry and eventually send the message to the dead-letter topic.

5. Provision the topics. `kafka-init` creates every topic listed in `KAFKA_TOPICS`,
   space-separated and **un-prefixed** — it prepends `KAFKA_TOPIC_PREFIX` itself. Set it in
   `.env` for local development and in `.env.production` on the VPS:

```bash
KAFKA_TOPICS="report-export.requested report-export.requested.dlq"
```
