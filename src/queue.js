const { spawn } = require('child_process');

class Queue {
  constructor(storage) {
    this.storage = storage;
    this.processingJobs = new Set();
    this.shutdownRequested = false;
  }

  async enqueue(jobData) {
    const job = {
      id: jobData.id || `job-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      command: jobData.command,
      state: 'pending',
      attempts: 0,
      max_retries: jobData.max_retries || (await this.storage.getConfig()).max_retries,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    await this.storage.addJob(job);
    return job;
  }

  async getNextPendingJob() {
    const jobs = await this.storage.getJobsByState('pending');
    
    // Sort by created_at to process oldest first
    jobs.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    
    // Check for jobs that are ready to retry (failed jobs with backoff delay)
    const failedJobs = await this.storage.getJobsByState('failed');
    const now = Date.now();
    
    for (const job of failedJobs) {
      if (job.next_retry_at && new Date(job.next_retry_at).getTime() <= now) {
        // Move job back to pending state for retry
        job.state = 'pending';
        delete job.next_retry_at;
        await this.storage.updateJob(job);
        return job;
      }
    }

    return jobs.length > 0 ? jobs[0] : null;
  }

  async lockJob(jobId) {
    if (this.processingJobs.has(jobId)) {
      return false;
    }
    this.processingJobs.add(jobId);
    return true;
  }

  async unlockJob(jobId) {
    this.processingJobs.delete(jobId);
  }

  async executeCommand(command) {
    return new Promise((resolve, reject) => {
      // Determine shell based on platform
      const isWindows = process.platform === 'win32';
      const shell = isWindows ? 'cmd.exe' : '/bin/sh';
      const shellArgs = isWindows ? ['/c'] : ['-c'];
      
      // Use spawn with stdio configuration that ignores stdin
      // This prevents "Input redirection is not supported" errors on Windows
      const child = spawn(shell, [...shellArgs, command], {
        stdio: ['ignore', 'pipe', 'pipe'], // ignore stdin, capture stdout and stderr
        windowsVerbatimArguments: false
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('error', (error) => {
        reject(error);
      });

      child.on('close', (code) => {
        if (code === 0) {
          resolve({ output: stdout || stderr });
        } else {
          const error = new Error(`Command failed: ${command}\n${stderr || stdout}`);
          error.code = code;
          reject(error);
        }
      });
    });
  }

  async processJob(job) {
    // Lock the job
    if (!await this.lockJob(job.id)) {
      return null; // Job is already being processed
    }

    try {
      // Update state to processing
      job.state = 'processing';
      job.updated_at = new Date().toISOString();
      await this.storage.updateJob(job);

      // Execute the command
      try {
        const result = await this.executeCommand(job.command);

        // Job completed successfully
        job.state = 'completed';
        job.updated_at = new Date().toISOString();
        job.output = result.output || '';
        await this.storage.updateJob(job);
        return job;
      } catch (error) {
        // Command failed
        job.attempts += 1;
        job.updated_at = new Date().toISOString();
        job.last_error = error.message;

        if (job.attempts >= job.max_retries) {
          // Move to DLQ
          job.state = 'dead';
          await this.storage.updateJob(job);
        } else {
          // Calculate exponential backoff
          const config = await this.storage.getConfig();
          const backoffBase = config.backoff_base || 2;
          const delaySeconds = Math.pow(backoffBase, job.attempts);
          const nextRetryAt = new Date(Date.now() + delaySeconds * 1000);
          
          job.state = 'failed';
          job.next_retry_at = nextRetryAt.toISOString();
          await this.storage.updateJob(job);
        }
        return job;
      }
    } finally {
      await this.unlockJob(job.id);
    }
  }

  async retryDeadJob(jobId) {
    const job = await this.storage.getJob(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }
    if (job.state !== 'dead') {
      throw new Error(`Job ${jobId} is not in DLQ`);
    }

    // Reset job to pending
    job.state = 'pending';
    job.attempts = 0;
    job.updated_at = new Date().toISOString();
    delete job.next_retry_at;
    delete job.last_error;
    await this.storage.updateJob(job);
    return job;
  }

  requestShutdown() {
    this.shutdownRequested = true;
  }

  isShutdownRequested() {
    return this.shutdownRequested;
  }
}

module.exports = Queue;

