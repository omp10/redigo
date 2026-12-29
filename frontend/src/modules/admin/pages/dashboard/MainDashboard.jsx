import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Car, CircleAlert, IndianRupee, RefreshCw, UserCheck, Users } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { BACKEND_LABEL } from '../../../../shared/api/runtimeConfig';

const DASHBOARD_REFRESH_INTERVAL_MS = 30000;

const count = (value) => Number(value || 0).toLocaleString('en-IN');
const currency = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const Card = ({ title, description, action, children, className = '' }) => (
  <section className={`rounded-2xl border border-slate-200 bg-white p-5 lg:p-6 ${className}`}>
    <div className="flex items-start justify-between gap-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        {description && <p className="mt-1 text-[13px] text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

const CardLink = ({ to, children }) => (
  <Link to={to} className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-indigo-700 hover:text-indigo-900">
    {children}
    <ArrowRight size={14} />
  </Link>
);

const MetricCard = ({ label, value, note, icon, to, isLoading }) => (
  <Link
    to={to}
    className="rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-indigo-400"
  >
    <div className="flex items-center justify-between gap-3">
      <p className="text-[14px] font-medium text-slate-600">{label}</p>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-indigo-50 text-indigo-700">
        {React.createElement(icon, { size: 18 })}
      </span>
    </div>
    {isLoading ? (
      <div className="mt-3 h-9 w-24 animate-pulse rounded-lg bg-slate-100" />
    ) : (
      <p className="mt-2 text-[30px] font-bold leading-9 tracking-[-0.03em] text-slate-900">{value}</p>
    )}
    <p className="mt-1 text-[13px] text-slate-500">{note}</p>
  </Link>
);

const StatRow = ({ label, value }) => (
  <div className="flex items-center justify-between gap-4 py-2.5">
    <dt className="text-[14px] text-slate-600">{label}</dt>
    <dd className="text-[14px] font-semibold tabular-nums text-slate-900">{value}</dd>
  </div>
);

const RevenueChart = ({ data }) => {
  const max = Math.max(0, ...data.map((item) => Number(item.amount || 0)));

  if (max === 0) {
    return (
      <div className="mt-5 flex h-[208px] flex-col items-center justify-center rounded-xl bg-slate-50 px-6 text-center">
        <p className="text-[14px] font-semibold text-slate-800">No completed rides in the last {data.length || 4} months</p>
        <p className="mt-1 text-[13px] text-slate-500">Monthly revenue will appear here once rides are completed.</p>
      </div>
    );
  }

  return (
    <ul className="mt-5 flex h-[208px] gap-3" aria-label="Revenue by month">
      {data.map((item, index) => {
        const amount = Number(item.amount || 0);
        const barLabel = `${item.label}: ${currency(amount)}`;

        return (
          <li
            key={`${item.label}-${index}`}
            tabIndex={0}
            aria-label={barLabel}
            className="group flex flex-1 flex-col items-center rounded-lg outline-none"
          >
            <div className="flex w-full flex-1 flex-col items-center justify-end border-b border-slate-300">
              <span className="mb-1.5 text-[12px] font-semibold tabular-nums text-slate-700">{currency(amount)}</span>
              <span
                className="w-full max-w-10 rounded-t-[4px] bg-indigo-500 transition-colors group-hover:bg-indigo-700 group-focus:bg-indigo-700"
                style={{ height: `${(amount / max) * 82}%` }}
              />
            </div>
            <span className="pt-2 text-[13px] text-slate-600">{item.label}</span>
          </li>
        );
      })}
    </ul>
  );
};

const MainDashboard = () => {
  const [dashboard, setDashboard] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [dashboardError, setDashboardError] = useState('');
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  useEffect(() => {
    let isMounted = true;
    const fetchDashboard = async (silent = false) => {
      try {
        if (silent) setIsRefreshing(true);
        const res = await adminService.getDashboardData();
        if (!isMounted) return;
        setDashboard(res?.data || res || {});
        setDashboardError('');
        setLastUpdatedAt(new Date());
      } catch (error) {
        if (!isMounted) return;
        setDashboardError(error?.message || `Could not reach ${BACKEND_LABEL}.`);
      } finally {
        if (isMounted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    };

    fetchDashboard();
    const interval = setInterval(() => fetchDashboard(true), DASHBOARD_REFRESH_INTERVAL_MS);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const drivers = dashboard?.totalDrivers || {};
  const today = dashboard?.todayEarnings || {};
  const overall = dashboard?.overallEarnings || {};
  const trips = dashboard?.overallTrips || {};
  const todayTrips = dashboard?.todayTrips || {};
  const tickets = dashboard?.notifiedSos || {};
  const tripTotal = Number(trips.total || 0);

  const tripStatuses = [
    { label: 'Completed', value: trips.completed },
    { label: 'Cancelled', value: trips.cancelled },
    { label: 'Open or scheduled', value: trips.scheduled },
  ];

  return (
    <div className="font-sans">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Overview</h1>
            <p className="mt-1 text-[14px] text-slate-500">Rides, revenue and people across the platform</p>
          </div>
          {lastUpdatedAt && (
            <p className="flex items-center gap-2 text-[13px] text-slate-500">
              <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
              Updated {lastUpdatedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </p>
          )}
        </div>

        {dashboardError && (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
            <CircleAlert size={20} className="mt-0.5 shrink-0" />
            <div>
              <p className="text-[14px] font-semibold">Dashboard data did not load</p>
              <p className="mt-0.5 text-[13px]">{dashboardError} It will try again automatically.</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Total revenue" value={currency(overall.total)} note="From completed rides" icon={IndianRupee} to="/admin/earnings" isLoading={isLoading} />
          <MetricCard label="Rides" value={count(trips.total)} note={`${count(todayTrips.total)} today`} icon={Car} to="/admin/trips" isLoading={isLoading} />
          <MetricCard label="Drivers" value={count(drivers.total)} note={`${count(drivers.approved)} approved, ${count(drivers.declined)} not approved`} icon={UserCheck} to="/admin/drivers" isLoading={isLoading} />
          <MetricCard label="Customers" value={count(dashboard?.totalUsers)} note="Registered accounts" icon={Users} to="/admin/users" isLoading={isLoading} />
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <Card
            title="Revenue by month"
            description="Fares from completed rides"
            action={<CardLink to="/admin/earnings">View earnings</CardLink>}
            className="xl:col-span-2"
          >
            {isLoading ? (
              <div className="mt-5 h-[208px] animate-pulse rounded-xl bg-slate-100" />
            ) : (
              <RevenueChart data={overall.chart || []} />
            )}
            <dl className="mt-5 grid grid-cols-1 gap-x-8 border-t border-slate-100 pt-3 sm:grid-cols-2">
              <StatRow label="Platform commission" value={currency(overall.admin_commission)} />
              <StatRow label="Driver earnings" value={currency(overall.driver_earnings)} />
              <StatRow label="Paid in cash" value={currency(overall.by_cash)} />
              <StatRow label="Paid online" value={currency(overall.by_card)} />
            </dl>
          </Card>

          <Card title="Today" description="Resets at midnight">
            <p className="mt-5 text-[30px] font-bold leading-9 tracking-[-0.03em] text-slate-900">{currency(today.total)}</p>
            <p className="mt-1 text-[13px] text-slate-500">Revenue so far</p>
            <dl className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
              <StatRow label="Platform commission" value={currency(today.admin_commission)} />
              <StatRow label="Driver earnings" value={currency(today.driver_earnings)} />
              <StatRow label="Cash" value={currency(today.by_cash)} />
              <StatRow label="Online" value={currency(today.by_card)} />
              <StatRow label="Completed rides" value={count(todayTrips.completed)} />
              <StatRow label="Cancelled rides" value={count(todayTrips.cancelled)} />
            </dl>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <Card
            title="Ride outcomes"
            description={`${count(tripTotal)} rides in total`}
            action={<CardLink to="/admin/trips">View rides</CardLink>}
            className="xl:col-span-2"
          >
            <ul className="mt-5 space-y-4">
              {tripStatuses.map(({ label, value }) => {
                const share = tripTotal ? Math.round((Number(value || 0) / tripTotal) * 100) : 0;

                return (
                  <li key={label}>
                    <div className="flex items-center justify-between text-[14px]">
                      <span className="text-slate-600">{label}</span>
                      <span className="tabular-nums text-slate-500">
                        <span className="font-semibold text-slate-900">{count(value)}</span> ({share}%)
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-indigo-100">
                      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${share}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card
            title="Support tickets"
            description="Requests from customers and drivers"
            action={<CardLink to="/admin/support/tickets">View tickets</CardLink>}
          >
            <dl className="mt-4 divide-y divide-slate-100">
              <StatRow label="Waiting for reply" value={count(tickets.pending)} />
              <StatRow label="Assigned" value={count(tickets.assigned)} />
              <StatRow label="Closed" value={count(tickets.closed)} />
            </dl>
            <Link
              to="/admin/safety"
              className="mt-4 flex items-center justify-between rounded-[10px] border border-slate-200 px-4 py-2.5 text-[14px] font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              Open SOS alerts
              <ArrowRight size={16} />
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default MainDashboard;
