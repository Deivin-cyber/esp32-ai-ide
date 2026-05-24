import { motion } from 'framer-motion';

const SECTION_CONFIG = {
    conditions: {
        label: 'Conditions',
        color: 'text-red-400',
        borderColor: 'border-red-500/30',
        bgColor: 'bg-red-500/10',
        pillBg: 'bg-red-500/20 border-red-400/40 text-red-200',
        dotColor: 'bg-red-400',
        icon: (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
        ),
    },
    actions: {
        label: 'Actions',
        color: 'text-yellow-400',
        borderColor: 'border-yellow-500/30',
        bgColor: 'bg-yellow-500/10',
        pillBg: 'bg-yellow-500/20 border-yellow-400/40 text-yellow-200',
        dotColor: 'bg-yellow-400',
        icon: (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
        ),
    },
    compoundConditions: {
        label: 'Compound Conditions',
        color: 'text-indigo-400',
        borderColor: 'border-indigo-500/30',
        bgColor: 'bg-indigo-500/10',
        pillBg: 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200',
        dotColor: 'bg-indigo-400',
        icon: (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v8m4-4H8" />
            </svg>
        ),
    },
    generatedExpressions: {
        label: 'Generated Expressions',
        color: 'text-teal-400',
        borderColor: 'border-teal-500/30',
        bgColor: 'bg-teal-500/10',
        pillBg: 'bg-teal-500/20 border-teal-400/40 text-teal-200',
        dotColor: 'bg-teal-400',
        icon: (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7h18M3 12h18M3 17h18" />
            </svg>
        ),
    },
    resolvedModules: {
        label: 'Resolved Modules',
        color: 'text-cyan-400',
        borderColor: 'border-cyan-500/30',
        bgColor: 'bg-cyan-500/10',
        pillBg: 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200',
        dotColor: 'bg-cyan-400',
        icon: (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
        ),
    },
    dependencies: {
        label: 'Dependencies',
        color: 'text-purple-400',
        borderColor: 'border-purple-500/30',
        bgColor: 'bg-purple-500/10',
        pillBg: 'bg-purple-500/20 border-purple-400/40 text-purple-200',
        dotColor: 'bg-purple-400',
        icon: (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h7" />
            </svg>
        ),
    },
    networking: {
        label: 'Networking',
        color: 'text-blue-400',
        borderColor: 'border-blue-500/30',
        bgColor: 'bg-blue-500/10',
        pillBg: 'bg-blue-500/20 border-blue-400/40 text-blue-200',
        dotColor: 'bg-blue-400',
        icon: (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
            </svg>
        ),
    },
    sensors: {
        label: 'Sensors',
        color: 'text-emerald-400',
        borderColor: 'border-emerald-500/30',
        bgColor: 'bg-emerald-500/10',
        pillBg: 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200',
        dotColor: 'bg-emerald-400',
        icon: (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18" />
            </svg>
        ),
    },
    outputs: {
        label: 'Outputs',
        color: 'text-pink-400',
        borderColor: 'border-pink-500/30',
        bgColor: 'bg-pink-500/10',
        pillBg: 'bg-pink-500/20 border-pink-400/40 text-pink-200',
        dotColor: 'bg-pink-400',
        icon: (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
            </svg>
        ),
    },
};

const containerVariants = {
    hidden: {},
    visible: { transition: { staggerChildren: 0.07 } },
};

const cardVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
};

const pillVariants = {
    hidden: { opacity: 0, scale: 0.85 },
    visible: { opacity: 1, scale: 1, transition: { duration: 0.25 } },
};

function Section({ configKey, items }) {
    const cfg = SECTION_CONFIG[configKey];
    if (!cfg) return null;

    const renderItem = (item) => {
        if (item == null) return '';
        if (typeof item === 'string') return item;
        if (typeof item === 'object') {
            return item.label ?? item.expression ?? item.name ?? JSON.stringify(item);
        }
        return String(item);
    };

    return (
        <motion.div
            variants={cardVariants}
            className={`rounded-xl border ${cfg.borderColor} ${cfg.bgColor} backdrop-blur-md p-4 flex flex-col gap-3`}
        >
            {/* Header */}
            <div className="flex items-center gap-2">
                <span className={`${cfg.color} flex items-center`}>{cfg.icon}</span>
                <h2 className={`text-xs font-semibold uppercase tracking-widest ${cfg.color}`}>
                    {cfg.label}
                </h2>
                <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-black/30 text-gray-500 font-mono">
                    {Array.isArray(items) ? items.length : 0}
                </span>
            </div>

            {/* Pills */}
            <motion.div
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                className="flex flex-wrap gap-2"
            >
                {Array.isArray(items) && items.length > 0 ? (
                    items.map((item, index) => (
                        <motion.span
                            key={index}
                            variants={pillVariants}
                            whileHover={{ scale: 1.05 }}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium tracking-tight cursor-default ${cfg.pillBg}`}
                        >
                            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dotColor} shrink-0`} />
                            {renderItem(item)}
                        </motion.span>
                    ))
                ) : (
                    <span className="text-gray-600 text-xs italic">None detected</span>
                )}
            </motion.div>
        </motion.div>
    );
}

function SkeletonCard() {
    return (
        <div className="rounded-xl border border-white/5 bg-white/[0.03] backdrop-blur-md p-4 flex flex-col gap-3 animate-pulse">
            <div className="flex items-center gap-2">
                <div className="w-3.5 h-3.5 rounded bg-white/10" />
                <div className="h-2.5 w-20 rounded bg-white/10" />
                <div className="ml-auto h-4 w-5 rounded-full bg-white/5" />
            </div>
            <div className="flex flex-wrap gap-2">
                <div className="h-6 w-16 rounded-full bg-white/10" />
                <div className="h-6 w-24 rounded-full bg-white/10" />
                <div className="h-6 w-14 rounded-full bg-white/10" />
            </div>
        </div>
    );
}

function IntentPlanPanel({ intentPlan, isLoading }) {
    const planSections = [
        { configKey: 'conditions', items: intentPlan?.conditions ?? intentPlan?.conditionGraph ?? [] },
        { configKey: 'compoundConditions', items: intentPlan?.compoundConditions ?? [] },
        { configKey: 'generatedExpressions', items: intentPlan?.generatedExpressions ?? [] },
        { configKey: 'resolvedModules', items: intentPlan?.resolvedModules ?? [] },
        { configKey: 'actions', items: intentPlan?.actions ?? [] },
        { configKey: 'dependencies', items: intentPlan?.dependencies ?? [] },
        { configKey: 'networking', items: intentPlan?.networking ?? [] },
        { configKey: 'sensors', items: intentPlan?.sensors ?? [] },
        { configKey: 'outputs', items: intentPlan?.outputs ?? [] },
    ];

    if (isLoading) {
        return (
            <div className="p-4 text-white font-sans">
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                        <div className="h-3 w-40 rounded bg-white/10 animate-pulse" />
                    </div>
                    <div className="h-4 w-8 rounded-full bg-white/5 animate-pulse" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
                </div>
            </div>
        );
    }

    if (!intentPlan) {
        return (
            <div className="p-4 text-white font-sans">
                <div className="flex items-center justify-center rounded-xl border border-white/5 bg-white/[0.03] backdrop-blur-md p-8 text-center">
                    <p className="text-sm text-gray-500 italic">No orchestration generated yet. Send a prompt to load backend intent planning.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="p-4 text-white font-sans">
            {/* Panel Header */}
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                    <h1 className="text-sm font-bold text-cyan-400 uppercase tracking-widest">
                        Intent Orchestration Plan
                    </h1>
                </div>
                <span className="text-[10px] text-gray-500 font-mono bg-black/30 px-2 py-0.5 rounded-full border border-white/5">
                    LIVE
                </span>
            </div>

            {/* Sections Grid */}
            <motion.div
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3"
                variants={containerVariants}
                initial="hidden"
                animate="visible"
            >
                {planSections.map((section) => (
                    <Section
                        key={section.configKey}
                        configKey={section.configKey}
                        items={section.items}
                    />
                ))}
            </motion.div>
        </div>
    );
}

export default IntentPlanPanel;