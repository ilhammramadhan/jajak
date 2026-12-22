import { LoginForm, ProFormText } from '@ant-design/pro-components';
import { history, useModel } from '@umijs/max';
import { Alert, Button, Form, Space } from 'antd';
import { useState } from 'react';
import { login } from '@/api';

interface Credentials {
  email: string;
  password: string;
}

export default function Login() {
  const { setInitialState } = useModel('@@initialState');
  const [form] = Form.useForm<Credentials>();
  const [error, setError] = useState<string>();

  const onFinish = async (values: Credentials) => {
    try {
      const user = await login(values);
      await setInitialState(user);
      history.replace('/surveys');
    } catch (e) {
      const status = (e as { response?: { status: number } }).response?.status;
      setError(status === 401 ? 'That email and password don’t match.' : 'Couldn’t reach the server. Try again.');
    }
  };

  const fillDemo = (email: string) => {
    form.setFieldsValue({ email, password: 'demo1234' });
    form.submit();
  };

  return (
    <main style={{ minHeight: '100vh', paddingTop: '10vh', background: '#efe6fd' }}>
      <LoginForm<Credentials>
        form={form}
        title="Jajak admin"
        subTitle="Build surveys and read the answers"
        submitter={{ searchConfig: { submitText: 'Log in' } }}
        onFinish={onFinish}
        containerStyle={{ maxWidth: 440, margin: '0 auto', padding: 32, height: 'auto', borderRadius: 28, background: '#fff' }}
      >
        {error && <Alert type="error" message={error} style={{ marginBottom: 20 }} />}
        <ProFormText name="email" label="Email" placeholder="" rules={[{ required: true, message: 'Enter your email.' }]} />
        <ProFormText.Password name="password" label="Password" placeholder="" rules={[{ required: true, message: 'Enter your password.' }]} />
        <Space style={{ marginBottom: 20 }} wrap>
          <span>Demo:</span>
          <Button size="small" onClick={() => { fillDemo('editor@jajak.test'); }}>
            Log in as editor
          </Button>
          <Button size="small" onClick={() => { fillDemo('viewer@jajak.test'); }}>
            Log in as viewer
          </Button>
        </Space>
      </LoginForm>
    </main>
  );
}
