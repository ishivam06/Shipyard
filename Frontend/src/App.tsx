import { useState } from 'react';
import { 
  Ship, 
  Rocket,
  CheckCircle2,
  Plus,
  RefreshCw,
  ChevronDown,
  ExternalLink,
  GitBranch,
  Code
} from 'lucide-react';
import { deployService } from './services/api';

// Types from existing logic
interface Deployment {
  id: string;
  status: string;
  timestamp: Date;
  repoUrl?: string;
  url?: string;
}

export default function App() {
  const [view, setView] = useState<'dashboard' | 'new'>('new');
  
  // Dashboard state
  const [deployments, setDeployments] = useState<Deployment[]>([]);

  // Form state
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('main');
  
  // Deploying state
  const [isDeploying, setIsDeploying] = useState(false);
  const [currentDeployStatus, setCurrentDeployStatus] = useState<string>('');

  // Fetch initial deployments if API supported it, but we manage state locally for now
  
  const handleDeploy = async () => {
    if (!repoUrl) return;
    setIsDeploying(true);
    setCurrentDeployStatus('Queued');
    
    try {
      const response = await deployService.deploy(repoUrl);
      
      const newDeployment: Deployment = {
        id: response.id,
        status: response.status || 'queued',
        timestamp: new Date(),
        repoUrl: repoUrl
      };
      
      setDeployments(prev => [newDeployment, ...prev]);

      // Poll status
      await deployService.pollStatus(response.id, (status) => {
        setCurrentDeployStatus(status.status);
        setDeployments(prev => prev.map(d => d.id === status.id ? { 
          ...d, 
          status: status.status,
          url: status.status === 'deployed' ? `https://${status.id}.yourdomain.com` : undefined 
        } : d));
        
        if (status.status === 'deployed') {
          setIsDeploying(false);
          setRepoUrl(''); // Reset form
          setView('dashboard');
        } else if (status.status === 'failed') {
          setIsDeploying(false);
          // could handle failure UI here
          setView('dashboard');
        }
      });
      
    } catch (err) {
      console.error("Deploy failed", err);
      setIsDeploying(false);
      setView('dashboard');
    }
  };

  const activeDeployments = deployments.filter(d => !['deployed', 'failed'].includes(d.status.toLowerCase()));
  const successfulDeployments = deployments.filter(d => d.status.toLowerCase() === 'deployed');

  return (
    <div className="bg-bg text-textMain min-h-screen font-sans flex flex-col items-center p-4 md:p-10">
      
      <div className="max-w-[1000px] w-full flex flex-col gap-6">
        
        {/* Navigation / Header */}
        <div className="flex bg-card border border-border rounded-xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-2 cursor-pointer" onClick={() => setView('dashboard')}>
              <Ship className="w-6 h-6 text-white" />
              <span className="text-white font-semibold text-lg tracking-wide">Shipyard</span>
            </div>
            <nav className="hidden md:flex items-center gap-6 mt-1">
              <button 
                onClick={() => setView('dashboard')} 
                className={`text-sm font-medium pb-1 border-b-2 transition-colors ${view === 'dashboard' ? 'text-accent border-accent' : 'text-textMuted border-transparent hover:text-textMain'}`}
              >
                Dashboard
              </button>
              <button 
                onClick={() => setView('new')} 
                className={`text-sm font-medium pb-1 border-b-2 transition-colors ${view === 'new' ? 'text-accent border-accent' : 'text-textMuted border-transparent hover:text-textMain'}`}
              >
                New Deployment
              </button>
            </nav>
          </div>
        </div>

        {/* MAIN CONTENT AREA */}
        <div className="bg-bg border border-border rounded-xl p-6 md:p-8 min-h-[500px] shadow-sm">
          
          {view === 'dashboard' ? (
            <div className="animate-in fade-in zoom-in-95 duration-300">
              <div className="flex items-center justify-between mb-8">
                 <h2 className="text-2xl font-semibold text-white">Dashboard</h2>
                 <button 
                   onClick={() => setView('new')}
                   className="flex items-center gap-2 bg-accent hover:bg-accentHover text-white px-4 py-2 rounded-md text-sm font-medium transition-colors"
                 >
                   <Plus className="w-4 h-4" />
                   Deploy New App
                 </button>
              </div>

              {/* Active / Queued Deployments */}
              {activeDeployments.length > 0 && (
                <div className="mb-10">
                  <h3 className="text-lg font-medium text-white mb-4 flex items-center gap-2">
                    <RefreshCw className="w-5 h-5 text-accent animate-spin" />
                    Active / Queued
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeDeployments.map(d => (
                      <div key={d.id} className="bg-panel border border-border rounded-lg p-5 flex flex-col gap-3">
                        <div className="flex justify-between items-start">
                          <div className="flex items-center gap-2 text-textMain font-medium truncate">
                             <Code className="w-4 h-4 text-textMuted" />
                             {d.repoUrl ? new URL(d.repoUrl).pathname.slice(1).replace('.git', '') : 'user/repo'}
                          </div>
                          <span className="bg-[#13233a] border border-[#204a87] text-accent px-2.5 py-1 rounded text-xs font-semibold uppercase tracking-wider">
                            {d.status}
                          </span>
                        </div>
                        <div className="text-xs text-textMuted font-mono">ID: {d.id}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Successful Deployments */}
              <div>
                <h3 className="text-lg font-medium text-white mb-4 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-success" />
                  Successful Deployments
                </h3>
                {successfulDeployments.length === 0 ? (
                  <div className="bg-card border border-border border-dashed rounded-lg p-10 text-center flex flex-col items-center justify-center">
                    <Ship className="w-12 h-12 text-border mb-3" />
                    <p className="text-textMuted mb-4">No successful deployments yet.</p>
                    <button 
                      onClick={() => setView('new')}
                      className="text-accent hover:text-accentHover text-sm font-medium transition-colors"
                    >
                      Create your first deployment
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4">
                    {successfulDeployments.map(d => (
                      <div key={d.id} className="bg-panel border border-border hover:border-[#30363d] rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors">
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center gap-2 text-white font-medium text-lg">
                             <Code className="w-5 h-5 text-textMuted" />
                             {d.repoUrl ? new URL(d.repoUrl).pathname.slice(1).replace('.git', '') : 'user/repo'}
                          </div>
                          <div className="flex items-center gap-4 text-sm text-textMuted">
                            <span className="flex items-center gap-1.5">
                              <GitBranch className="w-4 h-4" /> main
                            </span>
                            <span className="font-mono text-xs">ID: {d.id.substring(0,8)}</span>
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-3">
                           {d.url ? (
                             <a 
                               href={d.url} 
                               target="_blank" 
                               rel="noopener noreferrer"
                               className="flex items-center gap-2 text-sm bg-successBg border border-success text-success px-4 py-2 rounded-md hover:bg-[#1a4726] transition-colors"
                             >
                               Visit Site <ExternalLink className="w-4 h-4" />
                             </a>
                           ) : (
                             <span className="text-sm text-success bg-successBg px-3 py-1.5 rounded-md border border-success">
                               Deployed
                             </span>
                           )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="animate-in fade-in slide-in-from-right-8 duration-300">
              
              {isDeploying ? (
                /* DEPLOYING ANIMATION VIEW */
                <div className="flex flex-col items-center justify-center py-20 animate-in fade-in duration-500">
                  <div className="relative mb-8">
                    <div className="w-24 h-24 border-4 border-panel border-t-accent rounded-full animate-spin"></div>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <Rocket className="w-8 h-8 text-accent animate-pulse" />
                    </div>
                  </div>
                  <h3 className="text-2xl font-bold text-white mb-2">Deploying your App</h3>
                  <div className="flex items-center gap-2 text-textMuted bg-panel border border-border px-4 py-2 rounded-full mt-4">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span className="capitalize font-mono text-sm tracking-wide">{currentDeployStatus}...</span>
                  </div>
                  <p className="max-w-md text-center text-textMuted mt-8 text-sm">
                    We are pulling your repository, building the assets, and publishing it to the worldwide edge network. This usually takes around a minute.
                  </p>
                </div>
              ) : (
                /* NEW DEPLOYMENT FORM */
                <>
                  <div className="mb-8">
                    <h2 className="text-3xl font-bold text-white mb-2">Trigger New Deployment</h2>
                    <p className="text-textMuted">Deploy a GitHub repository instantly.</p>
                  </div>

                  <div className="flex flex-col lg:flex-row gap-8">
                    {/* Form */}
                    <div className="flex-1 space-y-6">
                      <div>
                        <label className="block text-sm text-textMain mb-2 font-medium">GitHub Repository URL</label>
                        <input 
                          type="text" 
                          value={repoUrl}
                          onChange={(e) => setRepoUrl(e.target.value)}
                          className="w-full bg-panel border border-border rounded-lg px-4 py-3 text-white focus:outline-none focus:border-accent transition-colors block shadow-sm placeholder-[#4b5563]"
                          placeholder="https://github.com/shivam/my-awesome-app"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-textMain mb-2 font-medium">Branch to Deploy</label>
                        <div className="relative focus-within:text-accent">
                          <select 
                            value={branch}
                            onChange={(e) => setBranch(e.target.value)}
                            className="w-full bg-panel border border-border rounded-lg px-4 py-3 text-white focus:outline-none focus:border-accent appearance-none transition-colors block shadow-sm"
                          >
                            <option value="main">main</option>
                            <option value="master">master</option>
                            <option value="dev">dev</option>
                          </select>
                          <ChevronDown className="w-5 h-5 absolute right-4 top-3.5 text-textMuted pointer-events-none" />
                        </div>
                      </div>
                    </div>

                    {/* Preview Panel */}
                    <div className="lg:w-[350px]">
                      <div className="bg-panel border border-border rounded-xl p-6 shadow-sm">
                        <h3 className="text-white font-semibold mb-6">Deployment Preview</h3>
                        
                        <div className="space-y-4 text-sm">
                          <div>
                            <span className="text-textMuted block mb-1">Repository</span>
                            <span className="text-white font-medium flex items-center gap-2 bg-[#181a20] border border-[#2b2f3a] p-2.5 rounded">
                              <Code className="w-4 h-4 text-textMuted" />
                              {repoUrl ? (
                                <span className="truncate">{new URL(repoUrl).pathname.slice(1).replace('.git', '')}</span>
                              ) : (
                                <span className="text-textMuted italic">Not provided</span>
                              )}
                            </span>
                          </div>
                          <div>
                            <span className="text-textMuted block mb-1">Branch</span>
                            <span className="text-white font-medium flex items-center gap-2 bg-[#181a20] border border-[#2b2f3a] p-2.5 rounded">
                              <GitBranch className="w-4 h-4 text-textMuted" />
                              {branch}
                            </span>
                          </div>
                        </div>
                        
                        <button 
                          onClick={handleDeploy}
                          disabled={!repoUrl || isDeploying}
                          className="mt-8 bg-accent hover:bg-accentHover disabled:opacity-50 disabled:hover:bg-accent disabled:cursor-not-allowed text-white font-medium px-6 py-3 rounded-lg shadow-lg shadow-accent/20 transition-all active:scale-95 w-full flex items-center justify-center gap-2"
                        >
                          <Rocket className="w-5 h-5" />
                          Deploy Project
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
          
        </div>
      </div>
    </div>
  );
}