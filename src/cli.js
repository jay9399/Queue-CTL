#!/usr/bin/env node

const { Command } = require('commander');
const Storage = require('./storage');
const Queue = require('./queue');
const WorkerManager = require('./worker-manager');

const program = new Command();

let storage, queue, workerManager;

async function initialize() {
  storage = new Storage();
  await storage.initialize();
  queue = new Queue(storage);
  workerManager = new WorkerManager(queue);
}

// Initialize on startup
initialize().catch(console.error);

program
  .name('queuectl')
  .description('A production-grade job queue system')
  .version('1.0.0');

// Enqueue command
program
  .command('enqueue')
  .description('Add a new job to the queue')
  .argument('<job-json>', 'Job JSON string')
  .action(async (jobJson) => {
    try {
      await initialize();
      // Handle Windows PowerShell escaping issues
      let jsonString = jobJson;
      // Remove outer quotes if present
      if ((jsonString.startsWith('"') && jsonString.endsWith('"')) ||
          (jsonString.startsWith("'") && jsonString.endsWith("'"))) {
        jsonString = jsonString.slice(1, -1);
      }
      // Unescape quotes
      jsonString = jsonString.replace(/\\"/g, '"').replace(/\\'/g, "'");
      
      const jobData = JSON.parse(jsonString);
      const job = await queue.enqueue(jobData);
      console.log(`Job enqueued: ${job.id}`);
      console.log(JSON.stringify(job, null, 2));
    } catch (error) {
      console.error('Error enqueuing job:', error.message);
      console.error('Received JSON string:', jobJson);
      process.exit(1);
    }
  });

// Worker commands
const workerCmd = program
  .command('worker')
  .description('Manage workers');

workerCmd
  .command('start')
  .description('Start one or more workers')
  .option('--count <number>', 'Number of workers to start', '1')
  .action(async (options) => {
    try {
      await initialize();
      const count = parseInt(options.count, 10);
      if (isNaN(count) || count < 1) {
        console.error('Count must be a positive number');
        process.exit(1);
      }
      await workerManager.start(count);
      // Keep process alive
      process.on('SIGINT', async () => {
        await workerManager.stop();
        process.exit(0);
      });
      process.on('SIGTERM', async () => {
        await workerManager.stop();
        process.exit(0);
      });
    } catch (error) {
      console.error('Error starting workers:', error.message);
      process.exit(1);
    }
  });

workerCmd
  .command('stop')
  .description('Stop running workers gracefully')
  .action(async () => {
    try {
      await initialize();
      await workerManager.stop();
      process.exit(0);
    } catch (error) {
      console.error('Error stopping workers:', error.message);
      process.exit(1);
    }
  });

// Status command
program
  .command('status')
  .description('Show summary of all job states & active workers')
  .action(async () => {
    try {
      await initialize();
      const allJobs = await storage.getAllJobs();
      
      const stats = {
        pending: 0,
        processing: 0,
        completed: 0,
        failed: 0,
        dead: 0
      };

      allJobs.forEach(job => {
        stats[job.state] = (stats[job.state] || 0) + 1;
      });

      console.log('\n=== Queue Status ===');
      console.log(`Pending:   ${stats.pending}`);
      console.log(`Processing: ${stats.processing}`);
      console.log(`Completed: ${stats.completed}`);
      console.log(`Failed:    ${stats.failed}`);
      console.log(`Dead (DLQ): ${stats.dead}`);
      console.log(`Total:     ${allJobs.length}`);

      const workers = workerManager.getStatus();
      console.log(`\n=== Workers ===`);
      console.log(`Active: ${workers.filter(w => w.isRunning).length}`);
      workers.forEach(worker => {
        console.log(`  ${worker.id}: ${worker.isRunning ? 'running' : 'stopped'}${worker.currentJob ? ` (job: ${worker.currentJob})` : ''}`);
      });
    } catch (error) {
      console.error('Error getting status:', error.message);
      process.exit(1);
    }
  });

// List command
program
  .command('list')
  .description('List jobs by state')
  .option('--state <state>', 'Filter by state (pending, processing, completed, failed, dead)')
  .action(async (options) => {
    try {
      await initialize();
      let jobs;
      if (options.state) {
        jobs = await storage.getJobsByState(options.state);
      } else {
        jobs = await storage.getAllJobs();
      }

      if (jobs.length === 0) {
        console.log('No jobs found');
        return;
      }

      console.log(`\n=== Jobs${options.state ? ` (${options.state})` : ''} ===`);
      jobs.forEach(job => {
        console.log(`\nID: ${job.id}`);
        console.log(`  Command: ${job.command}`);
        console.log(`  State: ${job.state}`);
        console.log(`  Attempts: ${job.attempts}/${job.max_retries}`);
        console.log(`  Created: ${job.created_at}`);
        if (job.next_retry_at) {
          console.log(`  Next Retry: ${job.next_retry_at}`);
        }
        if (job.last_error) {
          console.log(`  Last Error: ${job.last_error}`);
        }
      });
    } catch (error) {
      console.error('Error listing jobs:', error.message);
      process.exit(1);
    }
  });

// DLQ commands
const dlqCmd = program
  .command('dlq')
  .description('Dead Letter Queue operations');

dlqCmd
  .command('list')
  .description('View DLQ jobs')
  .action(async () => {
    try {
      await initialize();
      const deadJobs = await storage.getJobsByState('dead');
      
      if (deadJobs.length === 0) {
        console.log('No jobs in DLQ');
        return;
      }

      console.log(`\n=== Dead Letter Queue (${deadJobs.length} jobs) ===`);
      deadJobs.forEach(job => {
        console.log(`\nID: ${job.id}`);
        console.log(`  Command: ${job.command}`);
        console.log(`  Attempts: ${job.attempts}/${job.max_retries}`);
        console.log(`  Last Error: ${job.last_error || 'N/A'}`);
        console.log(`  Created: ${job.created_at}`);
      });
    } catch (error) {
      console.error('Error listing DLQ:', error.message);
      process.exit(1);
    }
  });

dlqCmd
  .command('retry')
  .description('Retry a job from DLQ')
  .argument('<job-id>', 'Job ID to retry')
  .action(async (jobId) => {
    try {
      await initialize();
      const job = await queue.retryDeadJob(jobId);
      console.log(`Job ${jobId} moved back to pending queue`);
      console.log(JSON.stringify(job, null, 2));
    } catch (error) {
      console.error(`Error retrying job: ${error.message}`);
      process.exit(1);
    }
  });

dlqCmd
  .command('remove')
  .description('Remove a job from DLQ (or remove all dead jobs)')
  .argument('[job-id]', 'Job ID to remove (omit to remove all dead jobs)')
  .option('--all', 'Remove all dead jobs')
  .action(async (jobId, options) => {
    try {
      await initialize();
      
      if (options.all) {
        // Remove all dead jobs
        const deadJobs = await storage.getJobsByState('dead');
        if (deadJobs.length === 0) {
          console.log('No dead jobs to remove');
          return;
        }
        
        for (const job of deadJobs) {
          await storage.deleteJob(job.id);
        }
        console.log(`Removed ${deadJobs.length} dead job(s) from DLQ`);
      } else if (jobId) {
        // Remove specific job
        const job = await storage.getJob(jobId);
        if (!job) {
          console.error(`Job ${jobId} not found`);
          process.exit(1);
        }
        if (job.state !== 'dead') {
          console.error(`Job ${jobId} is not in DLQ (current state: ${job.state})`);
          process.exit(1);
        }
        await storage.deleteJob(jobId);
        console.log(`Job ${jobId} removed from DLQ`);
      } else {
        // No job ID and no --all flag
        console.error('Please specify a job ID or use --all to remove all dead jobs');
        console.error('Usage: node src/cli.js dlq remove <job-id>');
        console.error('   or: node src/cli.js dlq remove --all');
        process.exit(1);
      }
    } catch (error) {
      console.error(`Error removing job: ${error.message}`);
      process.exit(1);
    }
  });

// Config commands
const configCmd = program
  .command('config')
  .description('Manage configuration');

configCmd
  .command('set')
  .description('Set a configuration value')
  .argument('<key>', 'Configuration key (max_retries, backoff_base)')
  .argument('<value>', 'Configuration value')
  .action(async (key, value) => {
    try {
      await initialize();
      const numValue = parseFloat(value);
      if (isNaN(numValue)) {
        console.error('Value must be a number');
        process.exit(1);
      }
      await storage.setConfig(key, numValue);
      console.log(`Configuration updated: ${key} = ${numValue}`);
    } catch (error) {
      console.error('Error setting config:', error.message);
      process.exit(1);
    }
  });

configCmd
  .command('get')
  .description('Get configuration values')
  .action(async () => {
    try {
      await initialize();
      const config = await storage.getConfig();
      console.log('\n=== Configuration ===');
      Object.entries(config).forEach(([key, value]) => {
        console.log(`${key}: ${value}`);
      });
    } catch (error) {
      console.error('Error getting config:', error.message);
      process.exit(1);
    }
  });

// Parse arguments
program.parse();

