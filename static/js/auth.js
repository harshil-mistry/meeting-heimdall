// Modern Auth System with React-like functionality
(function() {
    'use strict';

    // State management
    let currentForm = 'login';
    let isSubmitting = false;

    // DOM elements
    const elements = {
        // Forms
        loginForm: document.getElementById('login-form'),
        signupForm: document.getElementById('signup-form'),
        
        // Toggle elements
        formToggle: document.getElementById('form-toggle'),
        toggleText: document.getElementById('toggle-text'),
        formTitle: document.getElementById('form-title'),
        formSubtitle: document.getElementById('form-subtitle'),
        
        // Theme
        themeToggle: document.getElementById('theme-toggle'),
        themeIcon: document.getElementById('theme-icon'),
        
        // Messages
        messageContainer: document.getElementById('message-container'),
        
        // Password toggles
        toggleLoginPassword: document.getElementById('toggle-login-password'),
        toggleSignupPassword: document.getElementById('toggle-signup-password'),
        toggleSignupConfirmPassword: document.getElementById('toggle-signup-confirm-password'),
        
        // Password strength
        passwordStrengthBar: document.getElementById('password-strength-bar'),
        passwordStrengthText: document.getElementById('password-strength-text'),
        
        // Submit buttons
        loginSubmit: document.getElementById('login-submit'),
        signupSubmit: document.getElementById('signup-submit'),
        
        // Inputs
        loginEmail: document.getElementById('login-email'),
        loginPassword: document.getElementById('login-password'),
        signupName: document.getElementById('signup-name'),
        signupEmail: document.getElementById('signup-email'),
        signupPassword: document.getElementById('signup-password'),
        signupConfirmPassword: document.getElementById('signup-confirm-password')
    };

    // Initialize
    init();
    initCursorGlow();

    function init() {
        setupAnimatedBackground();
        setupThemeToggle();
        setupFormToggle();
        setupPasswordToggles();
        setupPasswordStrength();
        setupFormValidation();
        setupFormSubmissions();
        setupSocialLogin();
    }

    // Animated background
    function setupAnimatedBackground() {
        const threadsGroup = document.getElementById('animated-threads');
        if (threadsGroup) {
            for (let i = 0; i < 12; i++) {
                const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                const y = 100 + i * 50;
                path.setAttribute('d', `M-100 ${y} C 200 ${y-40}, 400 ${y+40}, 700 ${y} S 1100 ${y-40}, 1300 ${y}`);
                path.setAttribute('stroke', i % 3 === 0 ? 'url(#neonPulse1)' : (i % 3 === 1 ? 'url(#neonPulse2)' : 'url(#neonPulse3)'));
                path.setAttribute('stroke-width', String(0.8 + (i%3)*0.3));
                path.setAttribute('fill', 'none');
                path.setAttribute('filter', 'url(#neonGlow)');
                path.style.opacity = String(0.25 + (i%3)*0.1);
                path.style.animation = `flow${i%3} ${18+i*0.8}s ease-in-out ${i*0.3}s infinite alternate`;
                threadsGroup.appendChild(path);
            }
        }
    }

    // Theme toggle
    function setupThemeToggle() {
        function applyTheme(isLight) {
            if (isLight) {
                document.documentElement.style.setProperty('--bg', '#f7f8ff');
                document.documentElement.style.setProperty('--panel', 'rgba(255, 255, 255, 0.9)');
                document.documentElement.style.setProperty('--border', 'rgba(10, 10, 40, 0.08)');
                document.documentElement.style.setProperty('--text', '#0b0e1a');
                document.documentElement.style.setProperty('--muted', '#4b4f6b');
                document.documentElement.style.setProperty('--error', '#e54861');
                document.documentElement.style.setProperty('--success', '#08b98d');
                document.body.classList.add('light');
            } else {
                document.documentElement.style.setProperty('--bg', '#0f1226');
                document.documentElement.style.setProperty('--panel', 'rgba(255, 255, 255, 0.06)');
                document.documentElement.style.setProperty('--border', 'rgba(255, 255, 255, 0.12)');
                document.documentElement.style.setProperty('--text', '#eaf1ff');
                document.documentElement.style.setProperty('--muted', '#b8c1ff');
                document.documentElement.style.setProperty('--error', '#ff5c7c');
                document.documentElement.style.setProperty('--success', '#00e0a4');
                document.body.classList.remove('light');
            }
        }

        elements.themeToggle?.addEventListener('click', () => {
            const isLight = !document.body.classList.contains('light');
            applyTheme(isLight);
            localStorage.setItem('theme', isLight ? 'light' : 'dark');
            if (elements.themeIcon) elements.themeIcon.textContent = isLight ? '☀️' : '🌙';
        });

        // Initialize theme
        const saved = localStorage.getItem('theme');
        const isLight = saved === 'light';
        applyTheme(isLight);
        if (elements.themeIcon) elements.themeIcon.textContent = isLight ? '☀️' : '🌙';
    }

    // Form toggle
    function setupFormToggle() {
        elements.formToggle?.addEventListener('click', () => {
            currentForm = currentForm === 'login' ? 'signup' : 'login';
            switchForm();
        });
    }

    function switchForm() {
        const isLogin = currentForm === 'login';
        
        // Update UI
        if (elements.formTitle) elements.formTitle.textContent = isLogin ? 'Welcome Back' : 'Create Account';
        if (elements.formSubtitle) elements.formSubtitle.textContent = isLogin ? 'Sign in to your account' : 'Sign up for a new account';
        if (elements.toggleText) elements.toggleText.textContent = isLogin ? "Don't have an account?" : 'Already have an account?';
        if (elements.formToggle) elements.formToggle.textContent = isLogin ? 'Sign up' : 'Sign in';

        // Toggle forms
        if (elements.loginForm) {
            elements.loginForm.classList.toggle('form-visible', isLogin);
            elements.loginForm.classList.toggle('form-hidden', !isLogin);
        }
        if (elements.signupForm) {
            elements.signupForm.classList.toggle('form-visible', !isLogin);
            elements.signupForm.classList.toggle('form-hidden', isLogin);
        }

        // Clear messages and errors
        clearMessages();
        clearAllErrors();
    }

    // Password toggles
    function setupPasswordToggles() {
        elements.toggleLoginPassword?.addEventListener('click', () => togglePassword(elements.loginPassword));
        elements.toggleSignupPassword?.addEventListener('click', () => togglePassword(elements.signupPassword));
        elements.toggleSignupConfirmPassword?.addEventListener('click', () => togglePassword(elements.signupConfirmPassword));
    }

    function togglePassword(input) {
        if (input) {
            input.type = input.type === 'password' ? 'text' : 'password';
        }
    }

    // Password strength
    function setupPasswordStrength() {
        elements.signupPassword?.addEventListener('input', updatePasswordStrength);
    }

    function updatePasswordStrength() {
        const password = elements.signupPassword?.value || '';
        const strength = calculatePasswordStrength(password);
        
        if (elements.passwordStrengthBar) {
            elements.passwordStrengthBar.className = `password-strength-bar strength-${strength.level}`;
        }
        
        if (elements.passwordStrengthText) {
            elements.passwordStrengthText.textContent = strength.text;
        }
    }

    function calculatePasswordStrength(password) {
        let score = 0;
        let feedback = [];

        if (password.length >= 8) score += 1;
        else feedback.push('at least 8 characters');

        if (/[a-z]/.test(password)) score += 1;
        else feedback.push('lowercase letters');

        if (/[A-Z]/.test(password)) score += 1;
        else feedback.push('uppercase letters');

        if (/[0-9]/.test(password)) score += 1;
        else feedback.push('numbers');

        if (/[^A-Za-z0-9]/.test(password)) score += 1;
        else feedback.push('special characters');

        if (password.length === 0) return { level: 'weak', text: '' };
        if (score <= 2) return { level: 'weak', text: 'Weak password' };
        if (score === 3) return { level: 'fair', text: 'Fair password' };
        if (score === 4) return { level: 'good', text: 'Good password' };
        return { level: 'strong', text: 'Strong password' };
    }

    // Form validation
    function setupFormValidation() {
        // Real-time validation
        elements.loginEmail?.addEventListener('blur', () => validateLoginEmail());
        elements.loginPassword?.addEventListener('blur', () => validateLoginPassword());
        elements.signupName?.addEventListener('blur', () => validateSignupName());
        elements.signupEmail?.addEventListener('blur', () => validateSignupEmail());
        elements.signupPassword?.addEventListener('blur', () => validateSignupPassword());
        elements.signupConfirmPassword?.addEventListener('blur', () => validateSignupConfirmPassword());
    }

    function validateLoginEmail() {
        const email = elements.loginEmail?.value || '';
        const isValid = email.length >= 3;
        showFieldError('login-email-error', !isValid, 'Please enter a valid email or username');
        return isValid;
    }

    function validateLoginPassword() {
        const password = elements.loginPassword?.value || '';
        const isValid = password.length >= 3;
        showFieldError('login-password-error', !isValid, 'Password must be at least 3 characters');
        return isValid;
    }

    function validateSignupName() {
        const name = elements.signupName?.value || '';
        const isValid = name.length >= 2;
        showFieldError('signup-name-error', !isValid, 'Name must be at least 2 characters');
        return isValid;
    }

    function validateSignupEmail() {
        const email = elements.signupEmail?.value || '';
        const isValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
        showFieldError('signup-email-error', !isValid, 'Please enter a valid email address');
        return isValid;
    }

    function validateSignupPassword() {
        const password = elements.signupPassword?.value || '';
        const isValid = password.length >= 8;
        showFieldError('signup-password-error', !isValid, 'Password must be at least 8 characters');
        return isValid;
    }

    function validateSignupConfirmPassword() {
        const password = elements.signupPassword?.value || '';
        const confirmPassword = elements.signupConfirmPassword?.value || '';
        const isValid = password === confirmPassword && password.length > 0;
        showFieldError('signup-confirm-password-error', !isValid, 'Passwords do not match');
        return isValid;
    }

    function showFieldError(errorId, show, message) {
        const errorEl = document.getElementById(errorId);
        if (errorEl) {
            errorEl.textContent = message;
            errorEl.classList.toggle('hidden', !show);
        }
    }

    function clearAllErrors() {
        const errorElements = [
            'login-email-error', 'login-password-error',
            'signup-name-error', 'signup-email-error', 
            'signup-password-error', 'signup-confirm-password-error'
        ];
        errorElements.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.add('hidden');
        });
    }

    // Form submissions
    function setupFormSubmissions() {
        elements.loginForm?.addEventListener('submit', handleLoginSubmit);
        elements.signupForm?.addEventListener('submit', handleSignupSubmit);
    }

    async function handleLoginSubmit(e) {
        e.preventDefault();
        if (isSubmitting) return;

        const isValid = validateLoginEmail() && validateLoginPassword();
        if (!isValid) return;

        setLoading('login', true);
        clearMessages();

        try {
            const formData = new FormData(elements.loginForm);
            const response = await fetch('/login', {
                method: 'POST',
                body: formData
            });

            if (response.ok) {
                showToast('Login successful!', 'success');
                setTimeout(() => window.location.href = '/', 1000);
            } else {
                const error = await response.text();
                showMessage('Login failed: ' + error, 'error');
            }
        } catch (error) {
            showMessage('Network error. Please try again.', 'error');
        } finally {
            setLoading('login', false);
        }
    }

    async function handleSignupSubmit(e) {
        e.preventDefault();
        if (isSubmitting) return;

        const isValid = validateSignupName() && validateSignupEmail() && 
                       validateSignupPassword() && validateSignupConfirmPassword();
        if (!isValid) return;

        setLoading('signup', true);
        clearMessages();

        try {
            const formData = new FormData(elements.signupForm);
            const response = await fetch('/signup', {
                method: 'POST',
                body: formData
            });

            if (response.ok) {
                showToast('Account created successfully!', 'success');
                setTimeout(() => window.location.href = '/', 1000);
            } else {
                const error = await response.text();
                showMessage('Signup failed: ' + error, 'error');
            }
        } catch (error) {
            showMessage('Network error. Please try again.', 'error');
        } finally {
            setLoading('signup', false);
        }
    }

    function setLoading(form, loading) {
        isSubmitting = loading;
        const submitBtn = form === 'login' ? elements.loginSubmit : elements.signupSubmit;
        const textEl = form === 'login' ? document.getElementById('login-text') : document.getElementById('signup-text');
        const spinnerEl = form === 'login' ? document.getElementById('login-spinner') : document.getElementById('signup-spinner');

        if (submitBtn) {
            submitBtn.disabled = loading;
        }
        if (textEl) {
            textEl.classList.toggle('hidden', loading);
        }
        if (spinnerEl) {
            spinnerEl.classList.toggle('hidden', !loading);
        }
    }

    // Social login
    function setupSocialLogin() {
        // Google login
        document.querySelector('button[class*="Google"]')?.addEventListener('click', () => {
            showToast('Google login coming soon!', 'info');
        });

        // GitHub login
        document.querySelector('button[class*="GitHub"]')?.addEventListener('click', () => {
            showToast('GitHub login coming soon!', 'info');
        });
    }

    // Messages and toasts
    function showMessage(message, type) {
        if (elements.messageContainer) {
            elements.messageContainer.innerHTML = `
                <div class="px-4 py-3 rounded-lg border ${
                    type === 'error' ? 'bg-red-500/20 border-red-500/30 text-red-200' : 
                    type === 'success' ? 'bg-green-500/20 border-green-500/30 text-green-200' :
                    'bg-blue-500/20 border-blue-500/30 text-blue-200'
                }">
                    ${message}
                </div>
            `;
        }
    }

    function clearMessages() {
        if (elements.messageContainer) {
            elements.messageContainer.innerHTML = '';
        }
    }

    function showToast(message, type) {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        document.body.appendChild(toast);

        // Show toast
        setTimeout(() => toast.classList.add('show'), 100);

        // Hide toast
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => document.body.removeChild(toast), 300);
        }, 3000);
    }

    // Cursor Glow Effect
    function initCursorGlow() {
        const cursorGlow = document.getElementById('cursor-glow');
        if (!cursorGlow) return;

        let mouseX = 0;
        let mouseY = 0;
        let glowX = 0;
        let glowY = 0;
        let isMouseMoving = false;
        let mouseTimeout;

        // Smooth animation variables
        const ease = 0.15; // Lower = smoother, higher = more responsive
        let isGlowVisible = false;

        // Show glow on mouse move
        document.addEventListener('mousemove', (e) => {
            mouseX = e.clientX;
            mouseY = e.clientY;
            
            if (!isGlowVisible) {
                cursorGlow.classList.remove('hidden');
                isGlowVisible = true;
            }
            
            isMouseMoving = true;
            clearTimeout(mouseTimeout);
            
            // Hide glow after mouse stops moving
            mouseTimeout = setTimeout(() => {
                isMouseMoving = false;
                cursorGlow.classList.add('hidden');
                isGlowVisible = false;
            }, 1000);
        });

        // Enhanced glow for interactive elements
        document.addEventListener('mouseover', (e) => {
            const interactiveElements = ['button', 'a', 'input', 'select', 'textarea', '[role="button"]'];
            const isInteractive = interactiveElements.some(selector => 
                e.target.matches(selector) || e.target.closest(selector)
            );
            
            if (isInteractive) {
                cursorGlow.classList.add('interactive');
            } else {
                cursorGlow.classList.remove('interactive');
            }
        });

        // Smooth animation loop
        function animateGlow() {
            // Smooth interpolation
            glowX += (mouseX - glowX) * ease;
            glowY += (mouseY - glowY) * ease;
            
            // Update glow position
            cursorGlow.style.left = glowX + 'px';
            cursorGlow.style.top = glowY + 'px';
            
            requestAnimationFrame(animateGlow);
        }

        // Start animation loop
        animateGlow();

        // Hide glow when mouse leaves window
        document.addEventListener('mouseleave', () => {
            cursorGlow.classList.add('hidden');
            isGlowVisible = false;
        });

        // Show glow when mouse enters window
        document.addEventListener('mouseenter', () => {
            if (isMouseMoving) {
                cursorGlow.classList.remove('hidden');
                isGlowVisible = true;
            }
        });
    }

})();
