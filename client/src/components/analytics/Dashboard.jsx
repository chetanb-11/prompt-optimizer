import { useNavigate } from 'react-router-dom';
import useAnalyticsStore from '../../store/analyticsStore';
import useHistoryStore from '../../store/historyStore';
import ConfirmActionButton from '../common/ConfirmActionButton';
import { BarChart, Bar, PieChart, Pie, Cell, ResponsiveContainer, XAxis, YAxis, Tooltip, AreaChart, Area } from 'recharts';
import { Activity, Zap, Target, TrendingUp, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';

const COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4'];

export default function Dashboard() {
  const navigate = useNavigate();
  const {
    totalOptimizations,
    totalScores,
    getDailyUsageArray,
    getModeUsageArray,
    scoreHistory,
    resetAnalytics,
  } = useAnalyticsStore();
  const { history } = useHistoryStore();

  const dailyData = getDailyUsageArray();
  const modeData = getModeUsageArray();

  // Calculate average score
  const avgScore =
    scoreHistory.length > 0
      ? (scoreHistory.reduce((sum, s) => sum + s.score, 0) / scoreHistory.length).toFixed(1)
      : '—';

  // Recent scores for the mini chart
  const recentScores = scoreHistory.slice(-20).map((s, i) => ({
    i,
    score: s.score,
  }));

  const hasData = totalOptimizations > 0 || history.length > 0;
  const hasCharts = dailyData.length > 0 || modeData.length > 0 || recentScores.length > 1;

  return (
    <div className="space-y-6 min-w-0">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          icon={Zap}
          label="Total Optimizations"
          value={totalOptimizations}
          color="from-blue-500 to-cyan-500"
        />
        <StatCard
          icon={Target}
          label="Prompts Scored"
          value={totalScores}
          color="from-purple-500 to-violet-500"
        />
        <StatCard
          icon={TrendingUp}
          label="Avg Score"
          value={avgScore}
          suffix="/10"
          color="from-emerald-500 to-teal-500"
        />
        <StatCard
          icon={Activity}
          label="Saved Prompts"
          value={history.length}
          color="from-amber-500 to-orange-500"
        />
      </div>

      {!hasData ? (
        <div className="glass-card p-10 sm:p-16 text-center space-y-3">
          <Activity className="w-12 h-12 text-text-muted mx-auto" />
          <div>
            <p className="text-text-secondary text-sm font-medium">No analytics data yet</p>
            <p className="text-text-muted text-xs mt-1">Start optimizing prompts to see your dashboard</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold bg-primary/10 text-primary-light border border-primary/25 hover:bg-primary/20 transition-colors cursor-pointer"
          >
            Go to Optimizer
          </button>
        </div>
      ) : !hasCharts ? (
        <div className="glass-card p-8 sm:p-12 text-center space-y-2">
          <p className="text-text-secondary text-sm font-medium">No chart activity recorded yet</p>
          <p className="text-text-muted text-xs">
            Optimize or score a prompt to start tracking trends alongside your saved history.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Daily Usage Chart */}
          {dailyData.length > 0 && (
            <div className="glass-card p-4 sm:p-5 min-w-0">
              <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-4">
                Daily Usage
              </h3>
              <div className="w-full min-w-0 h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyData}>
                    <defs>
                      <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      tickFormatter={(d) => d.slice(-5)}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                      width={28}
                    />
                    <Tooltip
                      contentStyle={{
                        background: '#1e293b',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        fontSize: 12,
                        color: '#f1f5f9',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="count"
                      stroke="#3b82f6"
                      fill="url(#areaGradient)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Mode Usage Pie Chart */}
          {modeData.length > 0 && (
            <div className="glass-card p-4 sm:p-5 min-w-0">
              <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-4">
                Mode Usage
              </h3>
              {/* "Most Used Modes" gives the same numbers as text. */}
              <div aria-hidden="true" className="w-full min-w-0 h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart accessibilityLayer={false}>
                    <Pie
                      rootTabIndex={-1}
                      data={modeData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {modeData.map((_, index) => (
                        <Cell key={index} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: '#1e293b',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        fontSize: 12,
                        color: '#f1f5f9',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap justify-center gap-3 mt-2">
                {modeData.map((entry, index) => (
                  <div key={entry.name} className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ background: COLORS[index % COLORS.length] }}
                    />
                    <span className="text-[11px] sm:text-[11px] text-text-muted">{entry.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Score Trend */}
          {recentScores.length > 1 && (
            <div className="glass-card p-4 sm:p-5 min-w-0">
              <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-4">
                Score Trend (last 20)
              </h3>
              <div className="w-full min-w-0 h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={recentScores}>
                    <XAxis dataKey="i" hide />
                    <YAxis
                      domain={[0, 10]}
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      width={28}
                    />
                    <Tooltip
                      contentStyle={{
                        background: '#1e293b',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        fontSize: 12,
                        color: '#f1f5f9',
                      }}
                      formatter={(value) => [`${value}/10`, 'Score']}
                    />
                    <Bar dataKey="score" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Top Modes */}
          {modeData.length > 0 && (
            <div className="glass-card p-4 sm:p-5 min-w-0">
              <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-4">
                Most Used Modes
              </h3>
              <div className="space-y-3">
                {[...modeData]
                  .sort((a, b) => b.value - a.value)
                  .map((entry, index) => {
                    const maxVal = Math.max(...modeData.map((d) => d.value));
                    const percent = (entry.value / maxVal) * 100;
                    return (
                      <div key={entry.name} className="min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-sm text-text truncate">{entry.name}</span>
                          <span className="text-xs text-text-muted font-mono flex-shrink-0">{entry.value}</span>
                        </div>
                        <div className="w-full h-2 bg-surface-active rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full score-bar-fill"
                            style={{
                              width: `${percent}%`,
                              background: COLORS[index % COLORS.length],
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Reset */}
      {hasData && (
        <div className="flex justify-center">
          <ConfirmActionButton
            onConfirm={() => {
              resetAnalytics();
              toast.success('Analytics reset');
            }}
            confirmLabel="Confirm Reset"
            trigger={
              <span className="inline-flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5 flex-shrink-0" />
                Reset Analytics
              </span>
            }
            className="min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-xl text-xs text-text-muted hover:text-error-light hover:bg-error/10 transition-colors inline-flex items-center gap-1.5"
          />
        </div>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, suffix, color }) {
  return (
    <div className="glass-card p-4 sm:p-5 min-w-0">
      <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center mb-3`}>
        <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
      </div>
      <p className="text-xl sm:text-2xl font-bold text-text animate-count break-words">
        {value}
        {suffix && <span className="text-xs sm:text-sm text-text-muted font-normal">{suffix}</span>}
      </p>
      <p className="text-xs text-text-muted mt-0.5 break-words">{label}</p>
    </div>
  );
}
