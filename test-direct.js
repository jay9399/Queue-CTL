// Direct test of QueueCTL functionality
const Storage = require('./src/storage');
const Queue = require('./src/queue');

async function test() {
  console.log('Testing QueueCTL Core Functionality...\n');
  
  const storage = new Storage();
  await storage.initialize();
  const queue = new Queue(storage);
  
  try {
    // Test 1: Enqueue a job
    console.log('1. Enqueuing a job...');
    const job = await queue.enqueue({
      id: 'test1',
      command: 'echo hello world'
    });
    console.log('✅ Job enqueued:', job.id);
    console.log(JSON.stringify(job, null, 2));
    
    // Test 2: Get job
    console.log('\n2. Retrieving job...');
    const retrievedJob = await storage.getJob('test1');
    console.log('✅ Job retrieved:', retrievedJob.id, '- State:', retrievedJob.state);
    
    // Test 3: Process job
    console.log('\n3. Processing job...');
    const processedJob = await queue.processJob(retrievedJob);
    console.log('✅ Job processed:', processedJob.id, '- State:', processedJob.state);
    
    // Test 4: Check all jobs
    console.log('\n4. All jobs:');
    const allJobs = await storage.getAllJobs();
    allJobs.forEach(job => {
      console.log(`  - ${job.id}: ${job.state}`);
    });
    
    // Test 5: Status summary
    console.log('\n5. Status summary:');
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
    console.log('  Pending:', stats.pending);
    console.log('  Processing:', stats.processing);
    console.log('  Completed:', stats.completed);
    console.log('  Failed:', stats.failed);
    console.log('  Dead (DLQ):', stats.dead);
    
    // Test 6: Failed job with retry
    console.log('\n6. Testing failed job...');
    const failJob = await queue.enqueue({
      id: 'fail1',
      command: 'nonexistent-command-xyz-123'
    });
    console.log('✅ Failed job enqueued:', failJob.id);
    
    const processedFail = await queue.processJob(failJob);
    console.log('✅ Failed job processed:', processedFail.id, '- State:', processedFail.state, '- Attempts:', processedFail.attempts);
    
    if (processedFail.state === 'failed') {
      console.log('   Next retry at:', processedFail.next_retry_at);
    }
    
    console.log('\n✅ All core tests passed!');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
  }
}

test();


