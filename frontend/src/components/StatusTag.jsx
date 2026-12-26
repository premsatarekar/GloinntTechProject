import { STATUS_LABELS, STATUS_TONES } from '../constants/enums';

const Tag = ({ tone, children }) => <span className={`tag tag-${tone}`}>{children}</span>;

export const StatusTag = ({ status }) => <Tag tone={STATUS_TONES[status]}>{STATUS_LABELS[status] ?? status}</Tag>;
export const ActiveTag = ({ active }) => <Tag tone={active ? 'green' : 'grey'}>{active ? 'Active' : 'Inactive'}</Tag>;
