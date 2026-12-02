// One entry per queue-backed feature, plus its dead-letter topic. The names here are
// un-prefixed; KafkaProvider prepends KAFKA_TOPIC_PREFIX at publish and subscribe time.
export const KAFKA_TOPICS = {} as const;

export const KAFKA_HEADERS = {
  MESSAGE_ID: 'message-id',
  MESSAGE_TYPE: 'message-type',
  TRACE_ID: 'trace-id',
  ORIGINAL_TOPIC: 'original-topic',
  FAILURE_REASON: 'failure-reason',
} as const;
