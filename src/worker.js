class Worker {
  constructor(queue, workerId) {
    this.queue = queue;
    this.workerId = workerId;
    this.isRunning = false;
    this.currentJob = null;
  }

  async start() {
    this.isRunning = true;
    console.log(`Worker ${this.workerId} started`);

    while (this.isRunning && !this.queue.isShutdownRequested()) {
      try {
        const job = await this.queue.getNextPendingJob();
        
        if (job) {
          this.currentJob = job;
          await this.queue.processJob(job);
          this.currentJob = null;
        } else {
          // No jobs available, wait a bit
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      } catch (error) {
        console.error(`Worker ${this.workerId} error:`, error);
        this.currentJob = null;
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    // Wait for current job to finish if shutdown was requested
    if (this.currentJob) {
      console.log(`Worker ${this.workerId} finishing current job before shutdown...`);
      while (this.currentJob && this.currentJob.state === 'processing') {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }

    console.log(`Worker ${this.workerId} stopped`);
  }

  async stop() {
    this.isRunning = false;
  }

  getStatus() {
    return {
      id: this.workerId,
      isRunning: this.isRunning,
      currentJob: this.currentJob ? this.currentJob.id : null
    };
  }
}

module.exports = Worker;


