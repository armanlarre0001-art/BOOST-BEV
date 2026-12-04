function setFormSubmitting(form, isSubmitting, loadingLabel) {
  const submitBtn = form.querySelector('button[type="submit"]');
  if (!submitBtn) return;

  if (isSubmitting) {
    if (!submitBtn.dataset.origHtml) {
      submitBtn.dataset.origHtml = submitBtn.innerHTML;
    }
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${loadingLabel}`;
  } else {
    submitBtn.disabled = false;
    if (submitBtn.dataset.origHtml) {
      submitBtn.innerHTML = submitBtn.dataset.origHtml;
    }
  }
}

async function syncGuestCartOnAuth() {
  try {
    const rawCart = localStorage.getItem('boostbev_cart');
    if (!rawCart) return;

    const parsed = JSON.parse(rawCart);
    if (!Array.isArray(parsed) || parsed.length === 0) return;

    const payload = parsed
      .filter(item => item && item.product)
      .map(item => ({
        product: item.product._id || item.product.id || item.product,
        quantity: Math.max(1, Number(item.quantity) || 1)
      }))
      .filter(item => Boolean(item.product));

    if (payload.length === 0) return;

    await window.apiCall('/cart', {
      method: 'POST',
      body: { items: payload }
    });
  } catch (cartError) {
    console.warn('Cart sync skipped during sign-in:', cartError.message);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  const savedTheme = localStorage.getItem('boostbev_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);

  // Password visibility toggles
  document.querySelectorAll('.toggle-password-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.getAttribute('data-target'));
      const icon = btn.querySelector('i');
      if (!input) return;

      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      if (icon) {
        icon.className = isPassword ? 'fas fa-eye-slash' : 'fas fa-eye';
      }
    });
  });

  // Only redirect if token is actually valid on the server
  const verifiedUser = await window.checkAuthSession();
  if (verifiedUser) {
    redirectUser(verifiedUser);
    return;
  }

  // Panel Switchers
  const toRegisterLink = document.getElementById('switch-to-register');
  const toLoginLink = document.getElementById('switch-to-login');
  const toForgotLink = document.getElementById('switch-to-forgot');
  const forgotToLoginLink = document.getElementById('switch-forgot-to-login');
  const resetToLoginLink = document.getElementById('switch-reset-to-login');
  
  const loginPanel = document.getElementById('panel-login');
  const registerPanel = document.getElementById('panel-register');
  const forgotPanel = document.getElementById('panel-forgot');
  const resetPanel = document.getElementById('panel-reset');

  function showPanel(panel) {
    [loginPanel, registerPanel, forgotPanel, resetPanel].forEach(p => {
      if (p) p.classList.remove('active');
    });
    if (panel) panel.classList.add('active');
  }

  if (toRegisterLink) toRegisterLink.addEventListener('click', (e) => { e.preventDefault(); showPanel(registerPanel); });
  if (toLoginLink) toLoginLink.addEventListener('click', (e) => { e.preventDefault(); showPanel(loginPanel); });
  if (toForgotLink) toForgotLink.addEventListener('click', (e) => { e.preventDefault(); showPanel(forgotPanel); });
  if (forgotToLoginLink) forgotToLoginLink.addEventListener('click', (e) => { e.preventDefault(); showPanel(loginPanel); });
  if (resetToLoginLink) resetToLoginLink.addEventListener('click', (e) => { e.preventDefault(); showPanel(loginPanel); });

  // 1. LOGIN FLOW
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim().toLowerCase();
      const password = document.getElementById('login-password').value;

      if (!email || !password) {
        return window.showToast('Please enter both email and password', 'error');
      }

      setFormSubmitting(loginForm, true, 'Signing in...');

      try {
        const data = await window.apiCall('/auth/login', {
          method: 'POST',
          body: { email, password }
        });

        if (data.success && data.token && data.user) {
          localStorage.setItem('boostbev_token', data.token);
          localStorage.setItem('boostbev_user', JSON.stringify(data.user));
          window.showToast('Welcome back to BoostBev!');

          await syncGuestCartOnAuth();

          setTimeout(() => {
            redirectUser(data.user);
          }, 700);
        } else {
          setFormSubmitting(loginForm, false);
          window.showToast(data.message || 'Sign in failed. Please try again.', 'error');
        }
      } catch (error) {
        setFormSubmitting(loginForm, false);
        window.showToast(error.message || 'Sign in failed', 'error');
      }
    });
  }

  // 2. REGISTER FLOW
  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('register-name').value.trim();
      const email = document.getElementById('register-email').value.trim().toLowerCase();
      const password = document.getElementById('register-password').value;
      const confirmPassword = document.getElementById('register-confirm').value;

      if (!name || !email || !password) {
        return window.showToast('Please fill out all fields', 'error');
      }

      if (password.length < 6) {
        return window.showToast('Password must be at least 6 characters long', 'error');
      }

      if (password !== confirmPassword) {
        return window.showToast('Passwords do not match', 'error');
      }

      setFormSubmitting(registerForm, true, 'Creating Account...');

      try {
        const data = await window.apiCall('/auth/register', {
          method: 'POST',
          body: { name, email, password }
        });

        if (data.success && data.token && data.user) {
          localStorage.setItem('boostbev_token', data.token);
          localStorage.setItem('boostbev_user', JSON.stringify(data.user));
          window.showToast('Account registered successfully!');

          await syncGuestCartOnAuth();

          setTimeout(() => {
            redirectUser(data.user);
          }, 700);
        } else {
          setFormSubmitting(registerForm, false);
          window.showToast(data.message || 'Registration failed. Please try again.', 'error');
        }
      } catch (error) {
        setFormSubmitting(registerForm, false);
        window.showToast(error.message || 'Registration failed', 'error');
      }
    });
  }

  // 3. FORGOT PASSWORD FLOW
  const forgotForm = document.getElementById('forgot-form');
  let forgotEmailInput = '';
  let generatedCode = '';

  if (forgotForm) {
    forgotForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      forgotEmailInput = document.getElementById('forgot-email').value.trim().toLowerCase();

      if (!forgotEmailInput) {
        return window.showToast('Please enter your email address', 'error');
      }

      setFormSubmitting(forgotForm, true, 'Sending Code...');

      try {
        const data = await window.apiCall('/auth/forgot-password', {
          method: 'POST',
          body: { email: forgotEmailInput }
        });

        if (data.success) {
          generatedCode = data.resetCode;
          window.showToast('Reset code generated. Enter it to update your password.');
          
          // Pre-populate fields on reset sheet for simple verification
          const codeInput = document.getElementById('reset-code');
          if (codeInput) codeInput.value = generatedCode;

          showPanel(resetPanel);
        }
      } catch (error) {
        window.showToast(error.message || 'Could not send reset code', 'error');
      } finally {
        setFormSubmitting(forgotForm, false);
      }
    });
  }

  // 4. RESET PASSWORD FLOW
  const resetForm = document.getElementById('reset-form');
  if (resetForm) {
    resetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const enteredCode = document.getElementById('reset-code').value.trim();
      const newPassword = document.getElementById('reset-password').value;

      if (!enteredCode || !newPassword) {
        return window.showToast('Please enter both code and new password', 'error');
      }

      if (newPassword.length < 6) {
        return window.showToast('Password must be at least 6 characters', 'error');
      }

      if (enteredCode !== generatedCode) {
        return window.showToast('Invalid verification code', 'error');
      }

      setFormSubmitting(resetForm, true, 'Updating Password...');

      try {
        const data = await window.apiCall('/auth/reset-password', {
          method: 'POST',
          body: { email: forgotEmailInput, password: newPassword }
        });

        if (data.success) {
          window.showToast('Password updated! You can now log in.');
          showPanel(loginPanel);
        }
      } catch (error) {
        window.showToast(error.message || 'Could not update password', 'error');
      } finally {
        setFormSubmitting(resetForm, false);
      }
    });
  }
});

// Helper redirection utility
function redirectUser(user) {
  if (user.role === 'admin') {
    window.location.href = '/admin.html';
  } else {
    window.location.href = '/';
  }
}
