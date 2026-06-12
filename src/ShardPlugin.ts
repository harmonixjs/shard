import { Harmonix, HarmonixPlugin } from '@harmonixjs/core';

export class ShardPlugin implements HarmonixPlugin<'shard'> {
    readonly name = 'shard' as const;

    private bot!: Harmonix;

    init(bot: Harmonix): void {
        this.bot = bot;
    }

    get isSharded(): boolean {
        return this.bot.shard !== null;
    }

    get ids(): readonly number[] {
        return this.bot.shard?.ids ?? [0];
    }

    get count(): number {
        return this.bot.shard?.count ?? 1;
    }

    async broadcastEval<Result>(
        script: (client: Harmonix) => Result | Promise<Result>
    ): Promise<Result[]> {
        if (!this.bot.shard) {
            return [await script(this.bot)];
        }

        return this.bot.shard.broadcastEval(
            script as (client: any) => Result | Promise<Result>
        ) as Promise<Result[]>;
    }

    async fetchClientValues<Value = unknown>(property: string): Promise<Value[]> {
        if (!this.bot.shard) {
            return [this.readProperty(this.bot, property) as Value];
        }

        return this.bot.shard.fetchClientValues(property) as Promise<Value[]>;
    }

    async getGuildCount(): Promise<number> {
        const counts = await this.fetchClientValues<number>('guilds.cache.size');
        return counts.reduce((total, count) => total + count, 0);
    }

    private readProperty(target: unknown, property: string): unknown {
        return property.split('.').reduce<unknown>((value, key) => {
            if (value === null || value === undefined || typeof value !== 'object') {
                return undefined;
            }
            return (value as Record<string, unknown>)[key];
        }, target);
    }
}

declare module '@harmonixjs/core' {
    interface HarmonixPluginRegistry {
        shard: ShardPlugin;
    }
}
