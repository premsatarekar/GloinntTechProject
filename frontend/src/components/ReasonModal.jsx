import { Form, Input } from 'antd';
import { FormModal } from './FormModal';

/** Asks for the reason of a rejection or cancellation. */
export function ReasonModal({ label = 'Reason', children, ...props }) {
  return (
    <FormModal {...props}>
      {children}
      <Form.Item name="reason" label={label} rules={[{ required: true, whitespace: true, message: 'Please give a reason' }]}>
        <Input.TextArea rows={3} maxLength={500} showCount autoFocus />
      </Form.Item>
    </FormModal>
  );
}
