import React, { useState } from 'react';
import { Rocket, Loader2, AlertCircle, CheckCircle2, ExternalLink, GitBranch, Terminal } from 'lucide-react';
import { deployService, type DeploymentStatus } from '../services/api';

interface DeployFormProps {
  onDeploymentComplete: (deployment: DeploymentStatus) => void;
  onDeploymentStart: (id: string) => void;
}

export const DeployForm: React.FC<DeployFormProps> = ({ 
  onDeploymentComplete, 
  onDeploymentStart 
}) => {
  const [repoUrl, setRepoUrl] = useState('');
  const [isDeploying, setIsDeploying] = useState(false);
  const [currentStatus, setCurrentStatus] = useState<DeploymentStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deployedUrl, setDeployedUrl] = useState<string | null>(null);

  const validateRepoUrl = (url: string): boolean => {
    // Basic URL validation - check for common URL patterns
    if (!url || url.length === 0) return false;
    if (url.length > 500) return false;
    
    // Check for valid protocols
    const validProtocols = ['https://', 'http://', 'git://', 'ssh://'];
    const hasValidProtocol = validProtocols.some(proto => url.startsWith(proto));
    
    // Check for SSH pattern (user@host:path)
    const isSshPattern = /^[\w-]+@[\w-]+:[\w./-]+$/.test(url);
    
    // Check for path traversal attempts
    if (url.includes('..')) return false;
    
    return hasValidProtocol || isSshPattern;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!repoUrl.trim()) {
      setError('Please enter a repository URL');
      return;
    }

    if (!validateRepoUrl(repoUrl)) {
      setError('Please enter a valid repository URL');
      return;
    }

    setIsDeploying(true);
    setError(null);
    setCurrentStatus(null);
    setDeployedUrl(null);

    try {
      // Start deployment
      const response = await deployService.deploy(repoUrl);
      onDeploymentStart(response.id);
      setCurrentStatus({ id: response.id, status: response.status });

      // Poll for status updates
      const finalStatus = await deployService.pollStatus(
        response.id,
        (status) => {
          setCurrentStatus(status);
        }
      );

      onDeploymentComplete(finalStatus);
      
      if (finalStatus.status === 'deployed') {
        setDeployedUrl(`https://${finalStatus.id}.yourdomain.com`);
      }
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Deployment failed';
      setError(errorMessage);
    } finally {
      setIsDeploying(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      cloning: 'bg-blue-500/20 text-blue-400 border border-blue-500/30',
      uploading: 'bg-amber-500/20 text-amber-400 border border-amber-500/30',
      queued: 'bg-gray-500/20 text-gray-400 border border-gray-500/30',
      building: 'bg-purple-500/20 text-purple-400 border border-purple-500/30',
      deployed: 'bg-green-500/20 text-green-400 border border-green-500/30',
      failed: 'bg-red-500/20 text-red-400 border border-red-500/30',
      started: 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30',
    };
    
    const icons: Record<string, React.ReactNode> = {
      cloning: <Terminal className="w-3 h-3 animate-pulse" />,
      uploading: <GitBranch className="w-3 h-3" />,
      queued: <Terminal className="w-3 h-3" />,
      building: <Terminal className="w-3 h-3" />,
      deployed: <CheckCircle2 className="w-3 h-3" />,
      failed: <AlertCircle className="w-3 h-3" />,
      started: <Terminal className="w-3 h-3" />,
    };

    return (
      <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium ${styles[status] || styles.started}`}>
        {icons[status] || icons.started}
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="input-group">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <GitBranch className="h-5 w-5 text-gray-400" />
          </div>
          <input
            type="text"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            placeholder="https://github.com/username/repo.git"
            disabled={isDeploying}
            className="w-full pl-12 pr-4 py-4 text-base bg-gradient-to-r from-white/5 to-white/10 border border-white/20 rounded-xl 
                     focus:border-blue-500/50 focus:ring-4 focus:ring-blue-500/20 transition-all
                     disabled:bg-white/5 disabled:cursor-not-allowed
                     placeholder:text-gray-400"
          />
        </div>

        <button
          type="submit"
          disabled={isDeploying || !repoUrl.trim()}
          className="w-full py-3 px-6 text-sm font-semibold text-white bg-gradient-to-r 
                   from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 
                   rounded-lg transition-all duration-200 shadow-lg shadow-blue-500/25
                   disabled:opacity-50 disabled:cursor-not-allowed
                   flex items-center justify-center gap-2 hover:scale-105"
        >
          {isDeploying ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Deploying...
            </>
          ) : (
            <>
              <Rocket className="h-4 w-4" />
              Deploy Now
            </>
          )}
        </button>
      </form>

      {error && (
        <div className="p-4 bg-gradient-to-r from-red-500/10 to-red-600/10 border border-red-500/30 rounded-xl flex items-center gap-3 animate-shimmer">
          <AlertCircle className="h-5 w-5 text-red-400 flex-shrink-0" />
          <p className="text-red-300 text-sm">{error}</p>
        </div>
      )}

      {currentStatus && (
        <div className="space-y-4">
          <div className="bg-gradient-to-br from-white/5 to-white/10 border border-white/20 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Deployment ID</p>
                <p className="font-mono text-sm font-medium text-white">{currentStatus.id}</p>
              </div>
              {getStatusBadge(currentStatus.status)}
            </div>
          </div>

          {/* Progress Visualization */}
          <div className="bg-gradient-to-br from-white/5 to-white/10 border border-white/20 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-gray-300">Build Progress</span>
              <span className="text-xs text-gray-400">{currentStatus.status}</span>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-gray-400">
                <span>Clone</span>
                <span>Upload</span>
                <span>Build</span>
                <span>Deploy</span>
              </div>
              <div className="flex items-center gap-2">
                <div className={`w-1/4 h-2 rounded-full ${['cloning', 'uploading', 'building', 'deployed'].includes(currentStatus.status) ? 'bg-blue-500' : 'bg-gray-600'}`}></div>
                <div className={`w-1/4 h-2 rounded-full ${['uploading', 'building', 'deployed'].includes(currentStatus.status) ? 'bg-amber-500' : 'bg-gray-600'}`}></div>
                <div className={`w-1/4 h-2 rounded-full ${['building', 'deployed'].includes(currentStatus.status) ? 'bg-purple-500' : 'bg-gray-600'}`}></div>
                <div className={`w-1/4 h-2 rounded-full ${currentStatus.status === 'deployed' ? 'bg-green-500' : 'bg-gray-600'}`}></div>
              </div>
            </div>
          </div>

          {deployedUrl && (
            <div className="p-4 bg-gradient-to-r from-green-500/10 to-green-600/10 border border-green-500/30 rounded-xl animate-fade-in">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-green-400" />
                  <div>
                    <p className="text-sm text-green-300 font-medium">Deployment successful!</p>
                    <a 
                      href={deployedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-green-200 hover:text-green-100 font-medium hover:underline flex items-center gap-1 transition-colors"
                    >
                      {deployedUrl}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

