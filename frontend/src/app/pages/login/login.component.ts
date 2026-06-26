import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../../service/api.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule],
  template: `
    <main class="auth">
      <div class="auth__frame auth__frame--single">
        <section class="login-panel">
          <div class="login-header">
            <div class="login-logo-container">
              <div class="login-logo">
                <img src="kognitive.png" alt="Kognitive logo" />
              </div>
            </div>
            <h1 class="login-title">Welcome Back</h1>
            <p class="login-kicker">Kognitive Sales Auction</p>
            <p class="login-subtitle">
              Access your auction room, bids, and watchlist in one place
            </p>
          </div>

          <form class="login-form" (submit)="$event.preventDefault()">
            <ng-container *ngIf="step() === 'email'; else otpStep">
              <label class="form-field">
                <span class="form-label">Email Address</span>
                <input 
                  #emailInput 
                  type="email" 
                  name="email" 
                  autocomplete="email" 
                  placeholder="you@company.com" 
                  autofocus 
                  (keydown.enter)="requestOtp(emailInput.value)"
                  class="form-input"
                />
              </label>

              <button 
                class="login-button" 
                type="button" 
                [disabled]="loading()" 
                (click)="requestOtp(emailInput.value)"
              >
                <span *ngIf="!loading()">Continue with Email</span>
                <span *ngIf="loading()">
                  <span class="button-spinner"></span>
                  Sending OTP...
                </span>
              </button>
            </ng-container>

            <ng-template #otpStep>
              <div class="otp-container">
                <label class="form-field">
                  <span class="form-label">Email Address</span>
                  <input 
                    type="email" 
                    name="email" 
                    [value]="email()" 
                    disabled 
                    class="form-input"
                  />
                </label>

                <label class="form-field">
                  <span class="form-label">Verification Code</span>
                  <p class="form-helper">Check your email for a 6-digit code</p>
                  <input 
                    #otpInput 
                    type="text" 
                    inputmode="numeric" 
                    name="otp" 
                    autocomplete="one-time-code" 
                    placeholder="000000" 
                    maxlength="6"
                    (keydown.enter)="verifyOtp(otpInput.value)"
                    class="form-input form-input--otp"
                  />
                </label>

                <div *ngIf="showDevOtpPreview && devOtpPreview()" class="dev-otp-preview">
                  <p class="dev-label">Dev Mode - OTP:</p>
                  <p class="dev-value">{{ devOtpPreview() }}</p>
                </div>

                <button 
                  class="login-button" 
                  type="button" 
                  [disabled]="loading()" 
                  (click)="verifyOtp(otpInput.value)"
                >
                  <span *ngIf="!loading()">Verify & Sign In</span>
                  <span *ngIf="loading()">
                    <span class="button-spinner"></span>
                    Verifying...
                  </span>
                </button>

                <button 
                  class="change-email-button" 
                  type="button" 
                  [disabled]="loading()" 
                  (click)="backToEmail()"
                >
                  Use a different email
                </button>
              </div>
            </ng-template>

            <div 
              class="form-message"
              [class.form-message--error]="
                status().toLowerCase().includes('fail') ||
                status().toLowerCase().includes('invalid') ||
                status().toLowerCase().includes('required')
              "
              *ngIf="status()"
            >
              {{ status() }}
            </div>
          </form>

          <div class="login-footer">
            <p class="login-terms">By signing in, you agree to our <a href="#" class="footer-link">Terms of Service</a> and <a href="#" class="footer-link">Privacy Policy</a>.</p>
            <p class="login-copyright">© {{ year }} Kognitive Sales Auction. All rights reserved.</p>
          </div>
        </section>
      </div>
    </main>
  `,
  styleUrls: ['../../app.css', './login.component.css']
})
export class LoginComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly year = new Date().getFullYear();
  protected readonly status = signal<string>('');
  protected readonly loading = signal(false);
  protected readonly showDevOtpPreview = !environment.production && environment.showDevOtpPreview === true;
  protected readonly devOtpPreview = signal('');

  protected readonly step = signal<'email' | 'otp'>('email');
  protected readonly email = signal<string>('');


  requestOtp(email: string) {
    const trimmedEmail = String(email || '').trim().toLowerCase();
    if (!trimmedEmail) {
      this.status.set('Please enter your email.');
      return;
    }

    this.loading.set(true);
    this.status.set('Sending verification code...');

    this.api.requestOtp(trimmedEmail, 'login').subscribe({
      next: (res) => {
        this.email.set(trimmedEmail);
        this.step.set('otp');
        this.status.set('OTP sent. Check your email.');
        this.devOtpPreview.set(this.showDevOtpPreview ? String(res?.devOtp || '') : '');
        this.loading.set(false);
        setTimeout(() => (document.querySelector('input[name="otp"]') as HTMLInputElement | null)?.focus(), 50);
      },
      error: (err) => {
        const message = err?.error?.message || 'Failed to send OTP.';
        this.status.set(message);
        this.devOtpPreview.set('');
        this.loading.set(false);
      }
    });
  }

  verifyOtp(otp: string) {
    const email = this.email();
    const trimmedOtp = String(otp || '').trim();
    if (!email || !trimmedOtp) {
      this.status.set('Please enter the OTP code.');
      return;
    }

    this.loading.set(true);
    this.status.set('Verifying code...');

    this.api.verifyOtp(email, trimmedOtp, 'login').subscribe({
      next: (res) => {
        if ('token' in res && res.token) {
          localStorage.setItem('authToken', res.token);
          localStorage.setItem('authRole', res.role);
          const authEmail = res.role === 'admin' ? res.admin?.email : res.user?.email;

          const userDisplayName = [res.user?.firstName, res.user?.lastName]
            .filter(Boolean)
            .join(' ')
            .trim();
          const authName = res.role === 'admin' ? res.admin?.name : userDisplayName;
          if (authEmail) {
            localStorage.setItem('authEmail', authEmail);
          }
          if (authName) {
            localStorage.setItem('authName', authName);
          }

          const displayName = res.role === 'admin' ? res.admin?.name ?? 'Admin' : userDisplayName || 'User';
          this.status.set(`Welcome ${displayName} - login success!`);
          this.devOtpPreview.set('');
          this.loading.set(false);
          this.router.navigateByUrl(res.role === 'admin' ? '/admin-home' : '/user-home');
          return;
        }

        this.status.set('message' in res ? res.message : 'OTP verified, but no account exists for this email.');
        this.loading.set(false);
      },
      error: (err) => {
        const message = err?.error?.message || 'OTP verification failed.';
        this.status.set(message);
        this.loading.set(false);
      }
    });
  }

  backToEmail() {
    this.step.set('email');
    this.email.set('');
    this.status.set('');
    this.devOtpPreview.set('');
  }
}
