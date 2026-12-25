export const Avatar = ({ name, big }: { name: string; big?: boolean }) => (
  <span className={`ava h${1 + [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 5}${big ? ' big' : ''}`} aria-hidden>{name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>
)
