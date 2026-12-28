import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { authService } from '@/services/authService';
import { EmailForm } from './EmailForm';

vi.mock('@/services/authService', () => ({
  authService: { loginWithEmail: vi.fn() },
}));

const loginWithEmail = vi.mocked(authService.loginWithEmail);
const email = 'existing@example.test';
const password = ' example-password1! ';

beforeEach(() => {
  loginWithEmail.mockReset();
});

function fillCredentials() {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  const passwordInput = screen.getByLabelText('Password');
  fireEvent.change(passwordInput, { target: { value: password } });
  fireEvent.blur(passwordInput);
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

it('passes an existing password without uppercase to login unchanged', async () => {
  const user = { id: 'existing-user', email, name: 'Existing User' };
  loginWithEmail.mockResolvedValue({ access_token: 'test-token', user });
  const onSuccess = vi.fn();
  render(<EmailForm onSuccess={onSuccess} />);

  fillCredentials();

  await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(user));
  expect(loginWithEmail).toHaveBeenCalledExactlyOnceWith(email, password);
});

it('surfaces rejected credentials without reporting success', async () => {
  loginWithEmail.mockRejectedValue(new Error('Invalid email or password'));
  const onSuccess = vi.fn();
  render(<EmailForm onSuccess={onSuccess} />);

  fillCredentials();

  expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
  expect(loginWithEmail).toHaveBeenCalledExactlyOnceWith(email, password);
  expect(onSuccess).not.toHaveBeenCalled();
});

it('keeps missing passwords and invalid email addresses from reaching login', () => {
  render(<EmailForm />);
  const submit = screen.getByRole('button', { name: 'Sign in' });
  const emailInput = screen.getByLabelText('Email');
  fireEvent.change(emailInput, { target: { value: email } });
  expect(submit).toBeDisabled();

  fireEvent.change(emailInput, { target: { value: 'existing@invalid' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(submit);

  expect(screen.getByText('Please enter a valid email address')).toBeInTheDocument();
  expect(loginWithEmail).not.toHaveBeenCalled();
});
