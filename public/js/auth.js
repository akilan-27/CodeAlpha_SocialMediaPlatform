const register = page === 'register';
forms.account = async (data) => {
  await api('auth/' + page, 'POST', data);
  location.replace('/');
};
init(() => {
  if (me) {
    location.replace(profileUrl(me.username));
    return;
  }
  main.innerHTML = `<section class="panel stack auth">
 <h1>${register ? 'Join Orbit' : 'Welcome back'}</h1>
 <p class="muted">Share what you’re building with other developers.</p>
 <form class="stack" data-form="account">
 ${
   register
     ? `<label>Display name<input name="displayName" maxlength="48" required autocomplete="name"></label>
 <label>Username<input name="username" required pattern="[A-Za-z0-9_]{3,24}" title="Use 3–24 letters, digits or underscores" autocomplete="username"></label>
 <label>Email<input name="email" type="email" required maxlength="254" autocomplete="email"></label>`
     : '<label>Email or username<input name="identifier" autocomplete="username" required maxlength="254"></label>'
 }
 <label>Password<input name="password" type="password" minlength="8" maxlength="72" placeholder="At least 8 characters" required autocomplete="${register ? 'new' : 'current'}-password"></label>
 <button class="primary">${register ? 'Create account' : 'Sign in'}${icon('arrow-right')}</button></form>
 <a class="btn" href="/${register ? 'login' : 'register'}.html">${register ? 'Have an account? Sign in' : 'New to Orbit? Create an account'}</a></section>`;
});
