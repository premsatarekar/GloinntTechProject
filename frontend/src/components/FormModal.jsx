import { Form, Modal } from 'antd';

/**
 * A form inside a popup. `onSubmit` must return a promise.
 * It closes on success. On an error it stays open and marks the wrong fields.
 */
export function FormModal({ title, okText = 'Save', initialValues, onSubmit, onClose, isSaving, children, ...rest }) {
  const [form] = Form.useForm();

  async function submit(values) {
    try {
      await onSubmit(values);
      onClose();
    } catch (error) {
      // The toast is shown by queryClient.js. Here we only mark the fields.
      const fields = error.details?.fields ?? [];
      form.setFields(fields.filter(({ field }) => field).map(({ field, message }) => ({ name: field, errors: [message] })));
    }
  }

  return (
    <Modal
      open
      title={title}
      okText={okText}
      onOk={form.submit}
      onCancel={onClose}
      confirmLoading={isSaving}
      cancelButtonProps={{ disabled: isSaving }}
      mask={{ closable: false }}
      {...rest}
    >
      <Form form={form} layout="vertical" initialValues={initialValues} onFinish={submit} requiredMark="optional" disabled={isSaving}>
        {typeof children === 'function' ? children(form) : children}
      </Form>
    </Modal>
  );
}
