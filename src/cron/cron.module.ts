import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { SharedModule } from '../shared/shared.module.ts';
import { CRON_JOBS, type CronJobDefinition } from './cron-job.interface.ts';
import { CronRunner } from './cron-runner.service.ts';

// No controllers here, and only import modules without controllers: anything
// imported would expose its routes on the cron port.
@Module({
  imports: [ScheduleModule.forRoot(), SharedModule],
  providers: [
    CronRunner,
    // The single job list: a new job goes into `providers` above and `inject` below.
    {
      provide: CRON_JOBS,
      useFactory: (...jobs: CronJobDefinition[]) => jobs,
      inject: [],
    },
  ],
})
export class CronModule {}
