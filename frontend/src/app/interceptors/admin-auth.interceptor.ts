import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../environments/environment';

export const adminAuthInterceptor: HttpInterceptorFn = (req, next) => {
  // Attach token to protected API calls
  const apiOrigin = (environment.apiUrl || '').replace(/\/$/, '');
  const relativePrefixes = ['/api/admin', '/api/kogbucks', '/api/auctions', '/api/wishlist', '/api/notifications', '/api/user-info'];
  const absolutePrefixes = apiOrigin ? relativePrefixes.map((p) => `${apiOrigin}${p}`) : [];
  const protectedPrefixes = [...relativePrefixes, ...absolutePrefixes];

  if (!protectedPrefixes.some((prefix) => req.url.startsWith(prefix))) {
    return next(req);
  }

  const token = localStorage.getItem('authToken');
  if (!token) {
    return next(req);
  }

  return next(
    req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`
      }
    })
  );
};
