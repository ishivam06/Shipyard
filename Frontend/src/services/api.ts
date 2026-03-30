import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export interface DeploymentRequest {
  repoUrl: string;
}

export interface DeploymentResponse {
  id: string;
  message: string;
  status: string;
}

export interface DeploymentStatus {
  id: string;
  status: string;
}

export interface HealthStatus {
  status: string;
  timestamp: string;
  uptime: number;
  activeDeployments?: number;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 60000, // 60 second timeout
});

export const deployService = {
  /**
   * Initiate a new deployment
   */
  async deploy(repoUrl: string): Promise<DeploymentResponse> {
    const response = await api.post<DeploymentResponse>('/deploy', { repoUrl });
    return response.data;
  },

  /**
   * Get deployment status
   */
  async getStatus(id: string): Promise<DeploymentStatus> {
    const response = await api.get<DeploymentStatus>('/status', { params: { id } });
    return response.data;
  },

  /**
   * Poll deployment status until complete
   */
  async pollStatus(
    id: string, 
    onStatusUpdate: (status: DeploymentStatus) => void,
    intervalMs: number = 2000,
    maxAttempts: number = 300 // 10 minutes max
  ): Promise<DeploymentStatus> {
    let attempts = 0;
    
    const poll = async (): Promise<DeploymentStatus> => {
      try {
        const status = await this.getStatus(id);
        onStatusUpdate(status);
        
        // Check if deployment is complete or failed
        if (status.status === 'deployed' || status.status === 'failed') {
          return status;
        }
        
        attempts++;
        if (attempts >= maxAttempts) {
          throw new Error('Deployment polling timed out');
        }
        
        // Wait before next poll
        await new Promise(resolve => setTimeout(resolve, intervalMs));
        return poll();
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) {
          // Deployment not found yet, wait and retry
          await new Promise(resolve => setTimeout(resolve, intervalMs));
          attempts++;
          if (attempts >= maxAttempts) {
            throw new Error('Deployment polling timed out');
          }
          return poll();
        }
        throw error;
      }
    };
    
    return poll();
  },

  /**
   * Get health status
   */
  async getHealth(): Promise<HealthStatus> {
    const response = await api.get<HealthStatus>('/health');
    return response.data;
  },

  /**
   * Get active deployments
   */
  async getDeployments(): Promise<{ count: number; deployments: Array<{ id: string; directory: string; startedAt: string }> }> {
    const response = await api.get('/deployments');
    return response.data;
  },
};

export default api;