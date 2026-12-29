let profile;
async function refreshProfile(refreshPosts = false) {
  const data = await api('users/' + encodeURIComponent(params.get('u')));
  profile = data.user;
  document.title = profile.displayName + ' · Orbit';
  $('#profile').innerHTML = `<div class="banner"></div>
 <div class="row spread wrap">${person(profile)}${me?.id === profile.id ? '<button class="secondary" data-act="edit">Edit profile</button>' : follow(profile)}</div>
 <p class="copy">${esc(profile.bio)}</p>
 <div class="row wrap counts"><span><b>${profile.postCount}</b> posts</span>
 <button data-act="list" data-id="followers"><b>${profile.followerCount}</b> followers</button>
 <button data-act="list" data-id="following"><b>${profile.followingCount}</b> following</button></div>`;
  if (refreshPosts) drawPage(data);
}
actions.list = async (type) => {
  const { users } = await api('users/' + profile.id + '/' + type);
  show(
    type === 'followers' ? 'Followers' : 'Following',
    `<div class="stack">${people(users)}</div>`,
  );
};
actions.edit = () =>
  show(
    'Edit profile',
    `<form data-form="edit" class="stack">
 <label>Display name<input name="displayName" value="${esc(me.displayName)}" maxlength="48" required></label>
 <label>Bio<textarea name="bio" maxlength="200">${esc(me.bio)}</textarea></label>
 <label>Avatar colour<input name="avatarColor" type="color" value="${esc(me.avatarColor)}"></label>
 <button class="primary">Save changes</button></form>`,
  );
forms.edit = async (data) => {
  me = (await api('users/me', 'PATCH', data)).user;
  modal.close();
  header();
  await refreshProfile(true);
  toast('Profile updated');
};
init(async () => {
  if (!params.get('u')) {
    location.replace(me ? profileUrl(me.username) : '/login.html');
    return;
  }
  main.innerHTML = `<section class="panel profile stack" id="profile"></section><h2>Posts</h2>${timeline()}`;
  await Promise.all([sidebar(), refreshProfile(true)]);
});
