import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from 'recharts';
import { Overview, statusName } from '../types';
export const chartColors = ['#d6d9e2', '#a4b5e6', '#7b71e2', '#e1b66d', '#63b79d'];
export function ProgressChart({ data }: { data: Overview['trend'] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 12, right: 8, left: -28, bottom: 0 }}>
        <defs>
          <linearGradient id="completed-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7971df" stopOpacity={0.18} />
            <stop offset="100%" stopColor="#7971df" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 5" stroke="var(--line)" />
        <XAxis
          dataKey="month"
          axisLine={false}
          tickLine={false}
          tick={{ fill: '#93939e', fontSize: 12 }}
          dy={9}
        />
        <YAxis
          allowDecimals={false}
          axisLine={false}
          tickLine={false}
          tick={{ fill: '#93939e', fontSize: 12 }}
        />
        <Tooltip
          contentStyle={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 10,
            fontSize: 13,
          }}
        />
        <Area
          type="monotone"
          dataKey="created"
          name="Created"
          stroke="#b6bfd3"
          strokeWidth={2}
          strokeDasharray="4 4"
          fill="transparent"
        />
        <Area
          type="monotone"
          dataKey="completed"
          name="Completed"
          stroke="#7b71df"
          strokeWidth={2.5}
          fill="url(#completed-fill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
export function StatusChart({ data, total }: { data: Overview['statuses']; total: number }) {
  return (
    <div className="donut-wrap">
      <ResponsiveContainer width="100%" height={190}>
        <PieChart>
          <Pie
            data={data.filter((d) => d.value > 0)}
            dataKey="value"
            nameKey="name"
            innerRadius={65}
            outerRadius={85}
            paddingAngle={3}
            stroke="none"
            startAngle={90}
            endAngle={-270}
          >
            {data
              .filter((d) => d.value > 0)
              .map((d) => (
                <Cell key={d.name} fill={chartColors[data.findIndex((x) => x.name === d.name)]} />
              ))}
          </Pie>
          <Tooltip
            formatter={(v: number, n: string) => [v, statusName[n as keyof typeof statusName] || n]}
            contentStyle={{
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 8,
            }}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="donut-label">
        <strong>{total}</strong>
        <span>Total tasks</span>
      </div>
    </div>
  );
}
export function WorkloadChart({ data }: { data: Overview['workload'] }) {
  return (
    <ResponsiveContainer width="100%" height={250}>
      <BarChart
        data={data.map((d) => ({ ...d, name: d.name.split(' ')[0] }))}
        margin={{ left: -25 }}
      >
        <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
        <XAxis
          dataKey="name"
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 12, fill: '#93939e' }}
        />
        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#93939e' }} />
        <Tooltip
          contentStyle={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 8,
          }}
        />
        <Bar
          dataKey="assigned"
          name="Assigned"
          fill="#bcb5f0"
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
        />
        <Bar
          dataKey="completed"
          name="Completed"
          fill="#7e75df"
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
