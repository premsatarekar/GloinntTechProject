import { Pagination, Tooltip } from 'antd';
import dayjs from 'dayjs';
import { formatDate } from '../utils/format';
import { EmptyText } from './States';

/** Light to dark: the fuller the day, the darker the cell. */
function levelOf(percent) {
  if (percent === 0) return 0;
  if (percent <= 50) return 1;
  if (percent <= 80) return 2;
  return percent < 100 ? 3 : 4;
}

function DayCell({ day, startsWeek }) {
  const usedHours = (day.capacityHours * day.usedPercentage) / 100;
  const text = day.onLeave
    ? `${formatDate(day.date)}: on leave`
    : `${formatDate(day.date)}: ${day.usedPercentage}% booked (${usedHours} of ${day.capacityHours} h), ${100 - day.usedPercentage}% free`;
  return (
    <td className={startsWeek ? 'week-start' : undefined}>
      <Tooltip title={text}>
        <div tabIndex={0} aria-label={text} className={`day-cell ${day.onLeave ? 'on-leave' : `level-${levelOf(day.usedPercentage)}`}`}>
          {day.onLeave ? 'Leave' : day.usedPercentage || ''}
        </div>
      </Tooltip>
    </td>
  );
}

export function ScheduleTable({ data, meta, onPageChange, emptyText }) {
  if (data.employees.length === 0) return <EmptyText text={emptyText ?? 'Nobody is booked in this period'} />;
  const isMonday = (date) => dayjs(date).day() === 1;

  return (
    <>
      <div className="schedule-scroll">
        <table className="schedule">
          <thead>
            <tr>
              <th scope="col">Employee</th>
              {data.days.map((date) => (
                <th scope="col" key={date} className={isMonday(date) ? 'week-start' : undefined}>
                  <span>{dayjs(date).format('dd')[0]}</span>{dayjs(date).format('D')}
                  <small>{isMonday(date) ? dayjs(date).format('MMM') : ''}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.employees.map((employee) => (
              <tr key={employee.id}>
                <th scope="row">{employee.name}<small>{employee.designation}</small></th>
                {employee.days.map((day) => <DayCell key={day.date} day={day} startsWeek={isMonday(day.date)} />)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="schedule-footer">
        <ul className="legend" aria-label="Booked share of the day">
          <li><i className="level-0" />Free</li><li><i className="level-1" />Up to 50%</li><li><i className="level-2" />51 to 80%</li>
          <li><i className="level-3" />81 to 99%</li><li><i className="level-4" />Full</li><li><i className="on-leave" />Leave</li>
        </ul>
        {meta && meta.total > meta.pageSize && (
          <Pagination size="small" current={meta.page} pageSize={meta.pageSize} total={meta.total} onChange={onPageChange} showSizeChanger={false} />
        )}
      </div>
    </>
  );
}
