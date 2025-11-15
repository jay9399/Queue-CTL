const Worker = require('./worker');

class WorkerManager {
  constructor(queue) {
    this.queue = queue;
    this.workers = [];
  }

  async start(count = 1) {
    // Stop existing workers first
    await this.stop();

    for (let i = 0; i < count; i++) {
      const worker = new Worker(this.queue, `worker-${i + 1}`);
      this.workers.push(worker);
      // Start worker asynchronously
      worker.start().catch(error => {
        console.error(`Worker ${worker.workerId} crashed:`, error);
      });
    }

    console.log(`Started ${count} worker(s)`);
  }

  async stop() {
    this.queue.requestShutdown();
    
    // Stop all workers
    const stopPromises = this.workers.map(worker => worker.stop());
    await Promise.all(stopPromises);

    // Wait a bit for graceful shutdown
    await new Promise(resolve => setTimeout(resolve, 2000));

    this.workers = [];
    this.queue.shutdownRequested = false; // Reset for next start
    console.log('All workers stopped');
  }

  getStatus() {
    return this.workers.map(worker => worker.getStatus());
  }

  getCount() {
    return this.workers.length;
  }
}

module.exports = WorkerManager;


