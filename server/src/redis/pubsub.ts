import Redis from 'ioredis';

export type ChannelHandler = (message: string, channel: string) => void;

export interface PubSubBus {
  publish(channel: string, payload: unknown): Promise<void>;
  subscribe(channel: string, handler: ChannelHandler): Promise<void>;
  unsubscribe(channel: string, handler: ChannelHandler): Promise<void>;
  close(): Promise<void>;
}

export class RedisPubSubBus implements PubSubBus {
  private readonly pub: Redis;
  private readonly sub: Redis;
  private readonly listeners = new Map<string, Set<ChannelHandler>>();

  constructor(redisUrl: string) {
    this.pub = new Redis(redisUrl, { maxRetriesPerRequest: 3 });
    this.sub = new Redis(redisUrl, { maxRetriesPerRequest: 3 });

    this.sub.on('message', (channel, message) => {
      const handlers = this.listeners.get(channel);
      if (!handlers) return;
      for (const handler of handlers) {
        handler(message, channel);
      }
    });

    this.pub.on('error', (err) => console.error('[Redis pub error]', err.message));
    this.sub.on('error', (err) => console.error('[Redis sub error]', err.message));
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
    await this.pub.publish(channel, serialized);
  }

  async subscribe(channel: string, handler: ChannelHandler): Promise<void> {
    let set = this.listeners.get(channel);
    const isFirst = !set;
    if (!set) {
      set = new Set();
      this.listeners.set(channel, set);
    }
    set.add(handler);

    if (isFirst) {
      await this.sub.subscribe(channel);
    }
  }

  async unsubscribe(channel: string, handler: ChannelHandler): Promise<void> {
    const set = this.listeners.get(channel);
    if (!set) return;

    set.delete(handler);
    if (set.size === 0) {
      this.listeners.delete(channel);
      await this.sub.unsubscribe(channel);
    }
  }

  async close(): Promise<void> {
    this.listeners.clear();
    await Promise.all([this.pub.quit(), this.sub.quit()]);
  }
}

export class InMemoryPubSubBus implements PubSubBus {
  private readonly listeners = new Map<string, Set<ChannelHandler>>();

  async publish(channel: string, payload: unknown): Promise<void> {
    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const set = this.listeners.get(channel);
    if (!set) return;
    for (const handler of set) {
      handler(serialized, channel);
    }
  }

  async subscribe(channel: string, handler: ChannelHandler): Promise<void> {
    let set = this.listeners.get(channel);
    if (!set) {
      set = new Set();
      this.listeners.set(channel, set);
    }
    set.add(handler);
  }

  async unsubscribe(channel: string, handler: ChannelHandler): Promise<void> {
    const set = this.listeners.get(channel);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) {
      this.listeners.delete(channel);
    }
  }

  async close(): Promise<void> {
    this.listeners.clear();
  }
}
