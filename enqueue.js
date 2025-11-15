// Helper script for enqueueing jobs on Windows
// Usage: node enqueue.js job-id "command"
const Storage = require('./src/storage');
const Queue = require('./src/queue');

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error('Usage: node enqueue.js <job-id> <command> [max_retries]');
    process.exit(1);
  }

  const [jobId, command, maxRetries] = args;
  
  const storage = new Storage();
  await storage.initialize();
  const queue = new Queue(storage);

  try {
    const jobData = {
      id: jobId,
      command: command,
      max_retries: maxRetries ? parseInt(maxRetries) : undefined
    };
    
    const job = await queue.enqueue(jobData);
    console.log(`Job enqueued: ${job.id}`);
    console.log(JSON.stringify(job, null, 2));
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

main();


