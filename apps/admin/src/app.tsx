import { LogoutOutlined } from '@ant-design/icons';
import type { AdminUser } from '@jajak/survey-schema';
import { history } from '@umijs/max';
import type { RequestConfig, RunTimeLayoutConfig } from '@umijs/max';
import { Dropdown, message } from 'antd';
import { getMe, logout } from './api';

const LOGIN = '/login';

export async function getInitialState(): Promise<AdminUser | null> {
  const user = await getMe().catch(() => null);
  if (!user && history.location.pathname !== LOGIN) history.replace(LOGIN);
  return user;
}

export const request: RequestConfig = {
  timeout: 10_000,
  errorConfig: {
    errorHandler: (error: Error & { response?: { status: number } }, options: { skipErrorHandler?: boolean }) => {
      if (options.skipErrorHandler) throw error;
      const status = error.response?.status;
      if (status === 401) history.replace(LOGIN);
      else if (status === 403) void message.error('Your account can view surveys but not change them.');
      else void message.error("That didn't work. Check your connection and try again.");
      throw error;
    },
  },
};

export const layout: RunTimeLayoutConfig = ({ initialState, setInitialState }) => ({
  logo: false,
  layout: 'top',
  contentWidth: 'Fluid',
  fixedHeader: true,
  token: { header: { colorBgHeader: '#fff', colorHeaderTitle: '#d1265a' }, pageContainer: { paddingInlinePageContainerContent: 28 } },
  avatarProps: {
    title: initialState ? `${initialState.name} (${initialState.role})` : '',
    size: 'small',
    render: (_props, dom) => (
      <Dropdown
        menu={{
          items: [{ key: 'logout', icon: <LogoutOutlined />, label: 'Log out' }],
          onClick: () => {
            void logout().then(async () => {
              await setInitialState(null);
              history.replace(LOGIN);
            });
          },
        }}
      >
        {dom}
      </Dropdown>
    ),
  },
});
