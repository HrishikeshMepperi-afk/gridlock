import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import type {
  HourlyTrafficPoint,
  ModalImpactRecord,
  RoadImpactRecord,
} from '../../types/traffic';

interface VolumeTimelineChartProps {
  data: HourlyTrafficPoint[];
}

const tooltipStyle: React.CSSProperties = {
  backgroundColor: 'var(--color-bg-glass-strong)',
  borderColor: 'var(--color-border-strong)',
  borderRadius: 'var(--radius-control)',
  fontSize: 11,
  color: 'var(--color-text-primary)',
};

export const VolumeTimelineChart: React.FC<VolumeTimelineChartProps> = ({ data }) => {
  return (
    <div className="px-4 py-4 border-b border-border-subtle">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h3 className="font-heading text-xs font-semibold text-text-primary">
          Hourly Traffic Volume
        </h3>
        <span className="text-[10px] text-text-muted">06:00 – 22:00</span>
      </div>

      <div className="h-[155px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 6, left: -14, bottom: 0 }}>
            <defs>
              <linearGradient id="baseVolGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#737373" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#737373" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="modVolGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#ffffff" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#ffffff" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--color-border-subtle)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="hour"
              stroke="var(--color-text-muted)"
              tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
              tickLine={false}
            />
            <YAxis
              stroke="var(--color-text-muted)"
              tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => `${(Number(v) / 1000).toFixed(0)}k`}
            />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 10, paddingTop: 4 }} />
            <Area
              type="monotone"
              dataKey="baselineVolume"
              name="Baseline"
              stroke="#737373"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              fill="url(#baseVolGrad)"
            />
            <Area
              type="monotone"
              dataKey="modifiedVolume"
              name="Proposed"
              stroke="#ffffff"
              strokeWidth={2}
              fill="url(#modVolGrad)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

interface SpeedTransitComparisonChartProps {
  data: HourlyTrafficPoint[];
}

export const SpeedTransitComparisonChart: React.FC<SpeedTransitComparisonChartProps> = ({
  data,
}) => {
  return (
    <div className="px-4 py-4 border-b border-border-subtle">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h3 className="font-heading text-xs font-semibold text-text-primary">
          Bus Travel Time (8 km)
        </h3>
        <span className="text-[10px] text-text-muted">min</span>
      </div>

      <div className="h-[155px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-border-subtle)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="hour"
              stroke="var(--color-text-muted)"
              tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
              tickLine={false}
            />
            <YAxis
              stroke="var(--color-text-muted)"
              tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
              tickLine={false}
              axisLine={false}
              unit="m"
            />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 10, paddingTop: 4 }} />
            <Bar
              dataKey="baselineTransitTime"
              name="Baseline"
              fill="#52525b"
              radius={[2, 2, 0, 0]}
              maxBarSize={12}
            />
            <Bar
              dataKey="modifiedTransitTime"
              name="Proposed"
              fill="#ffffff"
              radius={[2, 2, 0, 0]}
              maxBarSize={12}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

interface CongestionDistributionChartProps {
  roadImpacts: RoadImpactRecord[];
}

export const CongestionDistributionChart: React.FC<CongestionDistributionChartProps> = ({
  roadImpacts,
}) => {
  const bucketize = (scores: number[]) => ({
    low: scores.filter((s) => s > 0 && s < 45).length,
    medium: scores.filter((s) => s >= 45 && s < 72).length,
    high: scores.filter((s) => s >= 72).length,
    closed: scores.filter((s) => s === 0).length,
  });

  const baseBuckets = bucketize(roadImpacts.map((r) => r.baselineCongestion));
  const modBuckets = bucketize(roadImpacts.map((r) => r.modifiedCongestion));

  const chartData = [
    { category: 'Free', Baseline: baseBuckets.low, Proposed: modBuckets.low },
    { category: 'Moderate', Baseline: baseBuckets.medium, Proposed: modBuckets.medium },
    { category: 'Congested', Baseline: baseBuckets.high, Proposed: modBuckets.high },
    { category: 'Restricted', Baseline: baseBuckets.closed, Proposed: modBuckets.closed },
  ];

  return (
    <div className="px-4 py-4 border-b border-border-subtle">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h3 className="font-heading text-xs font-semibold text-text-primary">
          Corridors by Load Band
        </h3>
        <span className="text-[10px] text-text-muted">{roadImpacts.length} roads</span>
      </div>

      <div className="h-[150px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 6, right: 6, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-border-subtle)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="category"
              stroke="var(--color-text-muted)"
              tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              stroke="var(--color-text-muted)"
              tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 10, paddingTop: 4 }} />
            <Bar dataKey="Baseline" fill="#52525b" radius={[2, 2, 0, 0]} maxBarSize={20} />
            <Bar dataKey="Proposed" fill="#ffffff" radius={[2, 2, 0, 0]} maxBarSize={20} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

interface ModalSpeedChartProps {
  records: ModalImpactRecord[];
}

export const ModalSpeedChart: React.FC<ModalSpeedChartProps> = ({ records }) => {
  const chartData = records.map((r) => ({
    mode: r.mode.replace('Two-wheelers', '2W').replace('Auto-rickshaws', 'Autos').replace('City buses', 'Buses'),
    Baseline: Number(r.baselineSpeedKmh.toFixed(1)),
    Proposed: Number(r.modifiedSpeedKmh.toFixed(1)),
  }));

  return (
    <div className="px-4 py-4 border-b border-border-subtle">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h3 className="font-heading text-xs font-semibold text-text-primary">
          Speed by Mode (km/h)
        </h3>
        <span className="text-[10px] text-text-muted">km/h</span>
      </div>

      <div className="h-[155px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-border-subtle)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="mode"
              stroke="var(--color-text-muted)"
              tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
              tickLine={false}
            />
            <YAxis
              stroke="var(--color-text-muted)"
              tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 10, paddingTop: 4 }} />
            <Bar dataKey="Baseline" fill="#52525b" radius={[2, 2, 0, 0]} maxBarSize={16} />
            <Bar dataKey="Proposed" fill="#ffffff" radius={[2, 2, 0, 0]} maxBarSize={16} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
