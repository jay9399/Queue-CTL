const fs = require('fs').promises;
const path = require('path');

const DATA_DIR = path.join(process.cwd(), '.queuectl');
const JOBS_FILE = path.join(DATA_DIR, 'jobs.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

class Storage {
  constructor() {
    this.jobs = new Map();
    this.config = {
      max_retries: 3,
      backoff_base: 2
    };
  }

  async initialize() {
    // Ensure data directory exists
    try {
      await fs.mkdir(DATA_DIR, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }

    // Load jobs
    try {
      const data = await fs.readFile(JOBS_FILE, 'utf8');
      const jobsArray = JSON.parse(data);
      this.jobs = new Map(jobsArray.map(job => [job.id, job]));
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.error('Error loading jobs:', error);
      }
    }

    // Load config
    try {
      const configData = await fs.readFile(CONFIG_FILE, 'utf8');
      this.config = { ...this.config, ...JSON.parse(configData) };
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.error('Error loading config:', error);
      }
    }
  }

  async saveJobs() {
    const jobsArray = Array.from(this.jobs.values());
    await fs.writeFile(JOBS_FILE, JSON.stringify(jobsArray, null, 2));
  }

  async saveConfig() {
    await fs.writeFile(CONFIG_FILE, JSON.stringify(this.config, null, 2));
  }

  async addJob(job) {
    this.jobs.set(job.id, job);
    await this.saveJobs();
  }

  async getJob(id) {
    return this.jobs.get(id);
  }

  async updateJob(job) {
    this.jobs.set(job.id, job);
    await this.saveJobs();
  }

  async getAllJobs() {
    return Array.from(this.jobs.values());
  }

  async getJobsByState(state) {
    return Array.from(this.jobs.values()).filter(job => job.state === state);
  }

  async getConfig() {
    return { ...this.config };
  }

  async setConfig(key, value) {
    this.config[key] = value;
    await this.saveConfig();
  }

  async deleteJob(jobId) {
    if (!this.jobs.has(jobId)) {
      throw new Error(`Job ${jobId} not found`);
    }
    this.jobs.delete(jobId);
    await this.saveJobs();
  }
}

module.exports = Storage;


