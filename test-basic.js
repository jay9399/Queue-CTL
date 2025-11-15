// Quick test script for QueueCTL
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

async function test() {
  console.log('Testing QueueCTL...\n');
  
  const CLI = 'node src/cli.js';
  
  try {
    // Test 1: Enqueue a job
    console.log('1. Enqueuing a job...');
    const jobJson = JSON.stringify({ id: 'test1', command: 'echo hello world' });
    const { stdout } = await execAsync(`${CLI} enqueue "${jobJson}"`);
    console.log(stdout);
    
    // Test 2: Check status
    console.log('\n2. Checking status...');
    const { stdout: statusOut } = await execAsync(`${CLI} status`);
    console.log(statusOut);
    
    // Test 3: List jobs
    console.log('\n3. Listing jobs...');
    const { stdout: listOut } = await execAsync(`${CLI} list`);
    console.log(listOut);
    
    // Test 4: Start worker (briefly)
    console.log('\n4. Starting worker for 3 seconds...');
    const workerProcess = exec(`${CLI} worker start --count 1`);
    
    setTimeout(async () => {
      workerProcess.kill();
      console.log('Worker stopped');
      
      // Check status again
      console.log('\n5. Checking status after processing...');
      const { stdout: finalStatus } = await execAsync(`${CLI} status`);
      console.log(finalStatus);
      
      console.log('\n✅ Basic tests completed!');
    }, 3000);
    
  } catch (error) {
    console.error('Error:', error.message);
  }
}

test();


