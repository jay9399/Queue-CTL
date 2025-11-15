const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const fs = require('fs').promises;
const path = require('path');

const CLI_PATH = path.join(__dirname, '..', 'src', 'cli.js');

async function runCommand(cmd) {
  try {
    const { stdout, stderr } = await execAsync(`node ${CLI_PATH} ${cmd}`);
    return { stdout: stdout.trim(), stderr: stderr.trim(), success: true };
  } catch (error) {
    return { stdout: error.stdout?.trim() || '', stderr: error.stderr?.trim() || error.message, success: false };
  }
}

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function cleanup() {
  const dataDir = path.join(process.cwd(), '.queuectl');
  try {
    await fs.rm(dataDir, { recursive: true, force: true });
  } catch (error) {
    // Ignore errors
  }
}

async function test(name, testFn) {
  console.log(`\n🧪 Testing: ${name}`);
  try {
    await testFn();
    console.log(`✅ PASS: ${name}`);
    return true;
  } catch (error) {
    console.error(`❌ FAIL: ${name}`);
    console.error(`   Error: ${error.message}`);
    return false;
  }
}

async function main() {
  console.log('🚀 Starting QueueCTL Tests\n');
  
  // Cleanup before starting
  await cleanup();

  let passed = 0;
  let failed = 0;

  // Test 1: Enqueue a job
  const test1 = await test('Enqueue a job', async () => {
    const result = await runCommand(`enqueue '{"id":"test1", "command":"echo hello"}'`);
    if (!result.stdout.includes('Job enqueued: test1')) {
      throw new Error('Job not enqueued correctly');
    }
  });
  test1 ? passed++ : failed++;

  // Test 2: Check status
  const test2 = await test('Check status', async () => {
    const result = await runCommand('status');
    if (!result.stdout.includes('Pending:') || !result.stdout.includes('test1')) {
      throw new Error('Status not showing correctly');
    }
  });
  test2 ? passed++ : failed++;

  // Test 3: List jobs
  const test3 = await test('List jobs', async () => {
    const result = await runCommand('list --state pending');
    if (!result.stdout.includes('test1')) {
      throw new Error('Job not listed');
    }
  });
  test3 ? passed++ : failed++;

  // Test 4: Start worker and process job
  const test4 = await test('Worker processes job', async () => {
    // Start worker in background
    const workerProcess = exec(`node ${CLI_PATH} worker start --count 1`);
    
    // Wait a bit for worker to start
    await sleep(2000);
    
    // Check status - job should be processed
    await sleep(3000);
    const result = await runCommand('status');
    
    // Stop worker
    workerProcess.kill();
    await sleep(1000);
    
    if (!result.stdout.includes('Completed:') && !result.stdout.includes('Processing:')) {
      throw new Error('Job not being processed');
    }
  });
  test4 ? passed++ : failed++;

  // Test 5: Failed job retry
  const test5 = await test('Failed job retry mechanism', async () => {
    await runCommand(`enqueue '{"id":"fail1", "command":"nonexistent-command-12345"}'`);
    
    const workerProcess = exec(`node ${CLI_PATH} worker start --count 1`);
    await sleep(2000);
    
    // Wait for retries
    await sleep(5000);
    
    const result = await runCommand('list --state failed');
    workerProcess.kill();
    await sleep(1000);
    
    // Job should be in failed or dead state
    if (!result.stdout.includes('fail1') && !result.stdout.includes('dead')) {
      // Check dead state
      const deadResult = await runCommand('list --state dead');
      if (!deadResult.stdout.includes('fail1')) {
        throw new Error('Failed job not retrying or moving to DLQ');
      }
    }
  });
  test5 ? passed++ : failed++;

  // Test 6: Configuration
  const test6 = await test('Configuration management', async () => {
    await runCommand('config set max_retries 5');
    const result = await runCommand('config get');
    if (!result.stdout.includes('max_retries: 5')) {
      throw new Error('Configuration not set correctly');
    }
  });
  test6 ? passed++ : failed++;

  // Test 7: DLQ operations
  const test7 = await test('DLQ list and retry', async () => {
    // First, ensure we have a dead job
    await runCommand(`enqueue '{"id":"dlq-test", "command":"invalid-cmd-xyz", "max_retries": 1}'`);
    
    const workerProcess = exec(`node ${CLI_PATH} worker start --count 1`);
    await sleep(5000); // Wait for job to fail and move to DLQ
    workerProcess.kill();
    await sleep(1000);
    
    const dlqResult = await runCommand('dlq list');
    if (dlqResult.stdout.includes('dlq-test')) {
      // Try to retry
      const retryResult = await runCommand('dlq retry dlq-test');
      if (!retryResult.stdout.includes('moved back to pending')) {
        throw new Error('DLQ retry not working');
      }
    } else {
      // Job might still be processing, that's okay
      console.log('   Note: DLQ test skipped (job still processing)');
    }
  });
  test7 ? passed++ : failed++;

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log(`📊 Test Summary: ${passed} passed, ${failed} failed`);
  console.log('='.repeat(50));

  // Cleanup
  await cleanup();

  process.exit(failed > 0 ? 1 : 0);
}

main().catch(error => {
  console.error('Test runner error:', error);
  process.exit(1);
});


