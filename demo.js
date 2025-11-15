// Demo script for QueueCTL
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const Storage = require('./src/storage');
const Queue = require('./src/queue');
const WorkerManager = require('./src/worker-manager');

async function demo() {
  console.log('🚀 QueueCTL Demo\n');
  console.log('='.repeat(50));
  
  // Initialize
  const storage = new Storage();
  await storage.initialize();
  const queue = new Queue(storage);
  const workerManager = new WorkerManager(queue);
  
  // Clean up any existing jobs
  console.log('\n1. Setting up...');
  
  // Enqueue some jobs
  console.log('\n2. Enqueuing jobs...');
  const jobs = [
    { id: 'demo1', command: 'echo "Job 1 completed"' },
    { id: 'demo2', command: 'echo "Job 2 completed"' },
    { id: 'demo3', command: 'echo "Job 3 completed"' },
    { id: 'demo4', command: 'sleep 1' }, // This will fail on Windows, but that's okay
  ];
  
  for (const jobData of jobs.slice(0, 3)) { // Only echo commands for Windows
    const job = await queue.enqueue(jobData);
    console.log(`   ✅ Enqueued: ${job.id}`);
  }
  
  // Show status
  console.log('\n3. Initial status:');
  const allJobs = await storage.getAllJobs();
  const stats = { pending: 0, processing: 0, completed: 0, failed: 0, dead: 0 };
  allJobs.forEach(job => stats[job.state] = (stats[job.state] || 0) + 1);
  console.log(`   Pending: ${stats.pending}, Completed: ${stats.completed}`);
  
  // Start workers
  console.log('\n4. Starting 2 workers...');
  await workerManager.start(2);
  
  // Wait for jobs to process
  console.log('\n5. Processing jobs (waiting 5 seconds)...');
  await new Promise(resolve => setTimeout(resolve, 5000));
  
  // Check final status
  console.log('\n6. Final status:');
  const finalJobs = await storage.getAllJobs();
  const finalStats = { pending: 0, processing: 0, completed: 0, failed: 0, dead: 0 };
  finalJobs.forEach(job => finalStats[job.state] = (finalStats[job.state] || 0) + 1);
  console.log(`   Pending: ${finalStats.pending}`);
  console.log(`   Processing: ${finalStats.processing}`);
  console.log(`   Completed: ${finalStats.completed}`);
  console.log(`   Failed: ${finalStats.failed}`);
  console.log(`   Dead (DLQ): ${finalStats.dead}`);
  
  // List completed jobs
  console.log('\n7. Completed jobs:');
  const completed = await storage.getJobsByState('completed');
  completed.forEach(job => {
    console.log(`   - ${job.id}: ${job.command}`);
  });
  
  // Stop workers
  console.log('\n8. Stopping workers...');
  await workerManager.stop();
  
  console.log('\n✅ Demo completed!');
  console.log('='.repeat(50));
}

demo().catch(error => {
  console.error('Demo error:', error);
  process.exit(1);
});


