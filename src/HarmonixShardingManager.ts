import {
    Collection,
    REST,
    Routes,
    Shard,
    ShardingManager,
    ShardingManagerOptions
} from 'discord.js';

export interface GatewaySessionStartLimit {
    total: number;
    remaining: number;
    reset_after: number;
    max_concurrency: number;
}

export interface GatewayBotInfo {
    url: string;
    shards: number;
    session_start_limit: GatewaySessionStartLimit;
}

export interface HarmonixShardingOptions extends ShardingManagerOptions {
    token?: string;
    /**
     * Refuse to spawn when Discord reports no remaining session starts.
     * @default true
     */
    guardSessionLimit?: boolean;
    /**
     * Log shard lifecycle information.
     * @default true
     */
    logging?: boolean;
}

export class HarmonixShardingManager extends ShardingManager {
    private readonly harmonixOptions: HarmonixShardingOptions;

    constructor(file: string, options: HarmonixShardingOptions = {}) {
        const token = options.token ?? process.env.BOT_TOKEN;
        if (!token) {
            throw new Error(
                'A Discord bot token is required in options.token or BOT_TOKEN.'
            );
        }

        super(file, {
            totalShards: 'auto',
            respawn: true,
            ...options,
            token
        });

        this.harmonixOptions = {
            guardSessionLimit: true,
            logging: true,
            ...options,
            token
        };

        if (this.harmonixOptions.logging) {
            this.on('shardCreate', shard => this.logShard(shard));
        }
    }

    async getGatewayInfo(): Promise<GatewayBotInfo> {
        const rest = new REST({ version: '10' }).setToken(this.harmonixOptions.token!);
        return rest.get(Routes.gatewayBot()) as Promise<GatewayBotInfo>;
    }

    async start(): Promise<Collection<number, Shard>> {
        const gateway = await this.getGatewayInfo();
        const shardCount = this.totalShards === 'auto'
            ? gateway.shards
            : this.totalShards;
        const shardStarts = Array.isArray(this.shardList)
            ? this.shardList.length
            : shardCount;

        if (
            this.harmonixOptions.guardSessionLimit &&
            gateway.session_start_limit.remaining < shardStarts
        ) {
            const resetAt = new Date(
                Date.now() + gateway.session_start_limit.reset_after
            ).toISOString();
            throw new Error(
                `Discord allows ${gateway.session_start_limit.remaining} more session ` +
                `starts, but ${shardStarts} shard(s) must start. Resets at ${resetAt}.`
            );
        }

        if (this.harmonixOptions.logging) {
            console.log(
                `[Harmonix] Starting ${shardStarts} shard(s). ` +
                `${gateway.session_start_limit.remaining}/` +
                `${gateway.session_start_limit.total} session starts remaining.`
            );
        }

        return this.spawn();
    }

    private logShard(shard: Shard): void {
        console.log(`[Harmonix] Launching shard ${shard.id}.`);
        shard.on('ready', () => {
            console.log(`[Harmonix] Shard ${shard.id} is ready.`);
        });
        shard.on('death', () => {
            console.error(`[Harmonix] Shard ${shard.id} exited.`);
        });
        shard.on('error', error => {
            console.error(`[Harmonix] Shard ${shard.id} error:`, error);
        });
    }
}
