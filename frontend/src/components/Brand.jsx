import { Link } from '../router';

export default function Brand({ to = '/', large = false, inverted = false }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 rounded-xl">
      <span className={`flex items-center justify-center rounded-2xl bg-gradient-to-br from-leaf-500 to-leaf-700 text-white shadow-sm ${large ? 'h-12 w-12' : 'h-9 w-9'}`}>
        <svg viewBox="0 0 24 24" className={large ? 'h-6 w-6' : 'h-5 w-5'} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M5 19c0-8.5 6-14 15-14 0 9-6 15-14.5 15" />
          <path d="M5 19l7.5-7.5" />
        </svg>
      </span>
      <span className={`font-extrabold tracking-tight ${large ? 'text-2xl' : 'text-lg'} ${inverted ? 'text-white' : 'text-stone-900 dark:text-white'}`}>
        Leaf<span className={inverted ? 'text-leaf-200' : 'text-leaf-700 dark:text-leaf-400'}>Guard</span>
      </span>
    </Link>
  );
}
