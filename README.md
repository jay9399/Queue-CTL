# QueueCTL - Production-Grade Job Queue System

A minimal, production-grade job queue system built with Node.js that supports background job processing, automatic retries with exponential backoff, and a Dead Letter Queue (DLQ).

## Live demo link - https://drive.google.com/file/d/188WTtMXnlTaGV0UoWJ-MZJTxL_L0JS1B/view?usp=sharing

## Features

- ✅ **Job Enqueuing**: Add jobs to the queue with custom commands
- ✅ **Multiple Workers**: Run multiple worker processes in parallel
- ✅ **Automatic Retries**: Failed jobs retry with exponential backoff
- ✅ **Dead Letter Queue**: Permanently failed jobs moved to DLQ
- ✅ **Persistent Storage**: Jobs persist across restarts (JSON-based)
- ✅ **Job Locking**: Prevents duplicate job processing
- ✅ **Graceful Shutdown**: Workers finish current jobs before stopping
- ✅ **CLI Interface**: Full-featured command-line interface
- ✅ **Configuration Management**: Configurable retry count and backoff base

## Installation

1. Clone the repository:

```bash
git clone <repository-url>
cd queuectl
```

2. Install dependencies:

```bash
npm install
```

3. Make the CLI executable (Linux/Mac):

```bash
chmod +x src/cli.js
```

## Usage Examples

### Enqueue a Job

**Linux/Mac:**

```bash
queuectl enqueue '{"id":"job1", "command":"sleep 2"}'
```

**Windows PowerShell:**
PowerShell has issues with JSON quotes. Use the helper script instead:

```bash
node enqueue.js job1 "sleep 2"
```

Or use the CLI with proper escaping (may require trial and error):

```powershell
node src/cli.js enqueue '{\"id\":\"job1\",\"command\":\"sleep 2\"}'
```

**Alternative (all platforms):**
You can also use the helper script:

```bash
node enqueue.js job1 "echo hello world"
```

### Start Workers

Start a single worker:

```bash
node src/cli.js worker start
```

Start multiple workers:

```bash
node src/cli.js worker start --count 3
```

**Note:** On Windows, use `node src/cli.js` instead of just `queuectl` unless you've set up the binary path.

### Stop Workers

```bash
node src/cli.js worker stop
```

### Check Status

```bash
node src/cli.js status
```

Output:

```
=== Queue Status ===
Pending:   2
Processing: 1
Completed: 5
Failed:    0
Dead (DLQ): 1
Total:     9

=== Workers ===
Active: 3
  worker-1: running (job: job-123)
  worker-2: running
  worker-3: running
```

### List Jobs

List all jobs:

```bash
node src/cli.js list
```

List jobs by state:

```bash
node src/cli.js list --state pending
node src/cli.js list --state completed
node src/cli.js list --state failed
node src/cli.js list --state dead
```

### Dead Letter Queue (DLQ)

View DLQ jobs:

```bash
node src/cli.js dlq list
```

Retry a job from DLQ:

```bash
node src/cli.js dlq retry job1
```

### Configuration

Get current configuration:

```bash
node src/cli.js config get
```

Set configuration values:

```bash
node src/cli.js config set max_retries 5
node src/cli.js config set backoff_base 3
```

## Architecture Overview

### Job Lifecycle

Jobs transition through the following states:

1. **pending**: Waiting to be picked up by a worker
2. **processing**: Currently being executed by a worker
3. **completed**: Successfully executed
4. **failed**: Failed, but retryable (will retry with exponential backoff)
5. **dead**: Permanently failed (moved to DLQ after max retries)

### Data Persistence

- Jobs are stored in `.queuectl/jobs.json`
- Configuration is stored in `.queuectl/config.json`
- Data persists across restarts

### Worker Management

- Multiple workers can process jobs in parallel
- Job locking prevents duplicate processing
- Graceful shutdown: workers finish current jobs before exiting
- Workers poll for pending jobs every second

### Retry & Backoff

- Failed jobs automatically retry with exponential backoff
- Backoff formula: `delay = base ^ attempts` seconds
- Default: `max_retries = 3`, `backoff_base = 2`
- After max retries, jobs move to DLQ

### Job Specification

Each job contains:

```json
{
  "id": "unique-job-id",
  "command": "echo 'Hello World'",
  "state": "pending",
  "attempts": 0,
  "max_retries": 3,
  "created_at": "2025-11-04T10:30:00Z",
  "updated_at": "2025-11-04T10:30:00Z"
}
```

## Project Structure

```
queuectl/
├── src/
│   ├── cli.js           # CLI interface
│   ├── storage.js       # Persistent storage layer
│   ├── queue.js         # Queue and job processing logic
│   ├── worker.js        # Worker implementation
│   └── worker-manager.js # Worker management
├── .queuectl/           # Data directory (created at runtime)
│   ├── jobs.json        # Job storage
│   └── config.json      # Configuration
├── package.json
└── README.md
```

## Assumptions & Trade-offs

### Assumptions

1. **Single Machine**: Designed for single-machine deployment (no distributed locking)
2. **File-based Storage**: JSON files for simplicity (can be upgraded to SQLite/PostgreSQL)
3. **Command Execution**: Commands run in the same environment as the worker process
4. **Exit Codes**: Commands that throw exceptions are considered failed

### Trade-offs

1. **Storage**: JSON files are simple but not ideal for high-throughput scenarios
2. **Locking**: In-memory locking works for single-process scenarios
3. **Polling**: Workers poll every second (could be optimized with file watching)
4. **No Priority Queues**: Jobs processed in FIFO order
5. **No Job Timeout**: Jobs run until completion or failure

## Testing Instructions

### Quick Demo

Run the included demo script:

```bash
node demo.js
```

### Manual Testing

1. **Basic Job Completion**:

```bash
# Terminal 1: Start workers
node src/cli.js worker start --count 2

# Terminal 2: Enqueue jobs (Windows: use enqueue.js helper)
node enqueue.js test1 "echo hello"
node enqueue.js test2 "echo world"

# Check status
node src/cli.js status
```

2. **Failed Job Retry**:

```bash
# Enqueue a job that will fail
node enqueue.js fail1 "nonexistent-command"

# Watch it retry and eventually move to DLQ
node src/cli.js list --state failed
node src/cli.js list --state dead
```

3. **Multiple Workers**:

```bash
# Start 3 workers
node src/cli.js worker start --count 3

# Enqueue multiple jobs (Windows PowerShell)
1..5 | ForEach-Object { node enqueue.js "job$_" "echo test $_" }

# Check that jobs are processed in parallel
node src/cli.js status
```

4. **Persistence**:

```bash
# Enqueue a job
node enqueue.js persist1 "echo test"

# Stop workers and restart
node src/cli.js worker stop
node src/cli.js worker start

# Job should still be there
node src/cli.js list
```

5. **DLQ Retry**:

```bash
# View DLQ
node src/cli.js dlq list

# Retry a job
node src/cli.js dlq retry <job-id>
```

### Test Script

Run the included test script:

```bash
npm test
```

## Expected Test Scenarios

✅ Basic job completes successfully  
✅ Failed job retries with backoff and moves to DLQ  
✅ Multiple workers process jobs without overlap  
✅ Invalid commands fail gracefully  
✅ Job data survives restart

## Configuration

Default configuration:

- `max_retries`: 3
- `backoff_base`: 2

These can be changed via CLI:

```bash
queuectl config set max_retries 5
queuectl config set backoff_base 3
```

## Troubleshooting

### Workers not processing jobs

- Check if workers are running: `queuectl status`
- Verify jobs are in pending state: `queuectl list --state pending`

### Jobs stuck in processing

- This can happen if a worker crashes. Restart workers: `queuectl worker stop && queuectl worker start`

### Data directory issues

- The `.queuectl` directory is created automatically
- If you encounter permission errors, check directory permissions

## Future Enhancements (Bonus Features)

- [ ] Job timeout handling
- [ ] Job priority queues
- [ ] Scheduled/delayed jobs (with `run_at`)
- [ ] Job output logging to files
- [ ] Metrics and execution stats
- [ ] Minimal web dashboard for monitoring

## License

MIT
ID: job1
  Command: timeout /t 2
  State: dead
  Attempts: 3/3
  Created: 2025-11-15T16:44:06.867Z
  Last Error: Command failed: timeout /t 2
ERROR: Input redirection is not supported, exiting the process immediately.


ID: job3
  Command: Hello World
  State: dead
  Attempts: 3/3
  Created: 2025-11-15T16:44:50.240Z
  Last Error: Command failed: Hello World
'Hello' is not recognized as an internal or external command,
operable program or batch file.
