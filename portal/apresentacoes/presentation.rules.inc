// Insert inside match /databases/{database}/documents, after the shared portal helpers.
// This is a module fragment, not a deployable ruleset. Keep the feature disabled until emulator QA.
function presentationsEnabled() {
  let cfg = get(/databases/$(database)/documents/portalV2Config/current).data;
  return cfg.enabled == true && cfg.presentationsEnabled == true;
}
function pActivity(c, a) {
  return /databases/$(database)/documents/portalV2Classes/$(c)/presentationActivities/$(a);
}
function pTopic(c, a, t) {
  return /databases/$(database)/documents/portalV2Classes/$(c)/presentationActivities/$(a)/topics/$(t);
}
function pClaim(c, a, u) {
  return /databases/$(database)/documents/portalV2Classes/$(c)/presentationActivities/$(a)/claims/$(u);
}
function pReservation(c, a, t) {
  return /databases/$(database)/documents/portalV2Classes/$(c)/presentationActivities/$(a)/reservations/$(t);
}
function pInvite(c, a, i) {
  return /databases/$(database)/documents/portalV2Classes/$(c)/presentationActivities/$(a)/invites/$(i);
}
function pStaff(c, a) {
  let role = /databases/$(database)/documents/portalV2Classes/$(c)/presentationRoles/$(request.auth.uid);
  return portalMonitor(c, 'presentations') && exists(role)
    && get(role).data.active == true && a in get(role).data.activityIds;
}
function pEligible(c, a) { return portalMember(c) && get(pActivity(c, a)).data.published == true; }
function pReservationsOpen(c,a) { return get(pActivity(c,a)).data.get('locked',false) == false; }
function pHasSubmission(c,a,t) {
 return exists(/databases/$(database)/documents/portalV2Classes/$(c)/presentationActivities/$(a)/submissions/$(t));
}
function pGroup(c, a) { return get(pActivity(c, a)).data.mode == 'group'; }
function pOwnTopic(c, a, t) {
  return portalMember(c) && get(pClaim(c, a, request.auth.uid)).data.topicId == t;
}
function pScore(n) { return n is number && n >= 0 && n <= 10; }
function pStudentActivity(c, a) {
  return pEligible(c, a)
    || (portalMember(c) && exists(pClaim(c, a, request.auth.uid)));
}
match /portalV2Classes/{c}/presentationRoles/{u} {
  allow get: if presentationsEnabled() && (portalAdmin() || (googleUser() && u == request.auth.uid));
  allow list, write: if presentationsEnabled() && portalAdmin();
}
match /portalV2Classes/{c}/presentationActivities/{a} {
  allow get, list: if presentationsEnabled() && (portalAdmin() || pStaff(c, a)
    || (portalMember(c) && resource.data.published == true));
  allow write: if presentationsEnabled() && portalAdmin();
  match /topics/{t} {
    allow read: if presentationsEnabled() && (pStudentActivity(c, a) || portalAdmin() || pStaff(c, a));
    allow create, delete: if presentationsEnabled() && portalAdmin();
    allow update: if presentationsEnabled() && (portalAdmin() || (
      pEligible(c, a) && pReservationsOpen(c,a) && resource.data.taken == false && request.resource.data.taken == true
      && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['taken'])
      && !exists(pClaim(c, a, request.auth.uid))
      && getAfter(pClaim(c, a, request.auth.uid)).data.topicId == t
      && getAfter(pClaim(c, a, request.auth.uid)).data.role == 'owner'
      && getAfter(pReservation(c, a, t)).data.owner == request.auth.uid
    ));
  }
  match /claims/{u} {
    allow get: if presentationsEnabled() && ((u == request.auth.uid && portalMember(c)) || portalAdmin() || pStaff(c, a));
    allow list: if presentationsEnabled() && (portalAdmin() || pStaff(c, a));
    allow update: if presentationsEnabled() && portalAdmin();
    allow delete: if presentationsEnabled() && portalAdmin();
    allow create: if presentationsEnabled() && pEligible(c, a) && pReservationsOpen(c,a) && u == request.auth.uid
      && request.resource.data.at == request.time
      && request.resource.data.name == get(portalMembership(c, u)).data.name
      && request.resource.data.topicId is string
      && ((request.resource.data.role == 'owner'
        && request.resource.data.keys().hasOnly(['topicId','role','name','at'])
        && get(pTopic(c, a, request.resource.data.topicId)).data.taken == false
        && getAfter(pTopic(c, a, request.resource.data.topicId)).data.taken == true
        && getAfter(pReservation(c, a, request.resource.data.topicId)).data.owner == u)
      || (request.resource.data.role == 'member' && pGroup(c, a)
        && request.resource.data.keys().hasOnly(['topicId','role','name','at','invite'])
        && request.resource.data.invite is string
        && get(pInvite(c, a, request.resource.data.invite)).data.used == false
        && getAfter(pInvite(c, a, request.resource.data.invite)).data.usedBy == u
        && getAfter(pInvite(c, a, request.resource.data.invite)).data.topicId == request.resource.data.topicId
        && getAfter(pReservation(c, a, request.resource.data.topicId)).data.lastMember == u
        && getAfter(pReservation(c, a, request.resource.data.topicId)).data.lastInvite == request.resource.data.invite));
  }
  match /reservations/{t} {
    allow get: if presentationsEnabled() && (pOwnTopic(c, a, t) || portalAdmin() || pStaff(c, a));
    allow list: if presentationsEnabled() && (portalAdmin() || pStaff(c, a));
    allow create: if presentationsEnabled() && pEligible(c, a) && pReservationsOpen(c,a)
      && request.resource.data.keys().hasOnly(['owner','ownerName','topic','status','count','reservationId','at'])
      && request.resource.data.owner == request.auth.uid && request.resource.data.at == request.time
      && request.resource.data.ownerName == get(portalMembership(c, request.auth.uid)).data.name
      && request.resource.data.status == 'active' && request.resource.data.count == 1
      && request.resource.data.reservationId is string && request.resource.data.reservationId.size() == 36
      && request.resource.data.topic == get(pTopic(c, a, t)).data.label
      && get(pTopic(c, a, t)).data.taken == false && getAfter(pTopic(c, a, t)).data.taken == true
      && !exists(pClaim(c, a, request.auth.uid))
      && getAfter(pClaim(c, a, request.auth.uid)).data.topicId == t;
    allow update: if presentationsEnabled() && (portalAdmin() || (
      pEligible(c, a) && pReservationsOpen(c,a) && pGroup(c, a) && !pHasSubmission(c,a,t) && resource.data.status == 'active' && resource.data.count < 8
      && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['count','lastInvite','lastMember'])
      && request.resource.data.count == resource.data.count + 1
      && request.resource.data.lastMember == request.auth.uid
      && request.resource.data.lastInvite is string
      && get(pInvite(c, a, request.resource.data.lastInvite)).data.used == false
      && getAfter(pInvite(c, a, request.resource.data.lastInvite)).data.usedBy == request.auth.uid
      && getAfter(pInvite(c, a, request.resource.data.lastInvite)).data.topicId == t
      && get(pInvite(c, a, request.resource.data.lastInvite)).data.reservationId == resource.data.reservationId
      && !exists(pClaim(c, a, request.auth.uid))
      && getAfter(pClaim(c, a, request.auth.uid)).data.topicId == t
    ));
    // A cancelled reservation must be archived atomically with an immutable audit event.
    allow delete: if presentationsEnabled() && portalAdmin();
  }
  match /invites/{i} {
    allow get: if presentationsEnabled() && (portalAdmin()
      || (pEligible(c, a) && pGroup(c, a) && resource.data.used == false));
    allow list, delete: if false;
    allow create: if presentationsEnabled() && pEligible(c, a) && pReservationsOpen(c,a) && pGroup(c, a)
      && i.matches('^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
      && request.resource.data.keys().hasOnly(['topicId','owner','reservationId','used','at'])
      && request.resource.data.owner == request.auth.uid && request.resource.data.used == false
      && request.resource.data.at == request.time
      && pOwnTopic(c, a, request.resource.data.topicId)
      && !pHasSubmission(c,a,request.resource.data.topicId)
      && get(pReservation(c, a, request.resource.data.topicId)).data.owner == request.auth.uid
      && request.resource.data.reservationId == get(pReservation(c, a, request.resource.data.topicId)).data.reservationId
      && get(pReservation(c, a, request.resource.data.topicId)).data.status == 'active';
    allow update: if presentationsEnabled() && pEligible(c, a) && pGroup(c, a)
      && resource.data.used == false && request.resource.data.used == true
      && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['used','usedBy'])
      && request.resource.data.usedBy == request.auth.uid
      && get(pReservation(c, a, resource.data.topicId)).data.owner == resource.data.owner
      && get(pReservation(c, a, resource.data.topicId)).data.reservationId == resource.data.reservationId
      && !exists(pClaim(c, a, request.auth.uid))
      && getAfter(pClaim(c, a, request.auth.uid)).data.topicId == resource.data.topicId
      && getAfter(pClaim(c, a, request.auth.uid)).data.invite == i
      && getAfter(pReservation(c, a, resource.data.topicId)).data.lastInvite == i;
  }
  match /submissions/{t} {
    allow get: if presentationsEnabled() && (pOwnTopic(c, a, t) || portalAdmin() || pStaff(c, a));
    allow list: if presentationsEnabled() && (portalAdmin() || pStaff(c, a));
    allow create: if presentationsEnabled() && pEligible(c, a) && pOwnTopic(c, a, t)
      && get(pReservation(c, a, t)).data.status == 'active'
      && get(pActivity(c, a)).data.kind == 'delivery'
      && get(pActivity(c, a)).data.deadline is timestamp
      && request.time < get(pActivity(c, a)).data.deadline
      && request.resource.data.keys().hasOnly(['destination','format','link','reference','submittedBy','submittedAt'])
      && request.resource.data.submittedBy == request.auth.uid && request.resource.data.submittedAt == request.time
      && request.resource.data.format in ['pdf','link']
      && (get(pActivity(c, a)).data.format == 'both' || request.resource.data.format == get(pActivity(c, a)).data.format)
      && request.resource.data.link is string && request.resource.data.reference is string
      && ((request.resource.data.destination == 'sigaa' && request.resource.data.link == ''
        && request.resource.data.reference.size() > 0 && request.resource.data.reference.size() <= 240)
      || (request.resource.data.destination == 'drive' && request.resource.data.reference == ''
        && request.resource.data.link.size() <= 2048
        && ((request.resource.data.format == 'pdf'
           && request.resource.data.link.matches('^https://drive[.]google[.]com/file/d/[A-Za-z0-9_-]{1,160}/view$'))
          || (request.resource.data.format == 'link'
           && request.resource.data.link.matches('^https://(drive[.]google[.]com|docs[.]google[.]com|sigaa[.]sig[.]ufal[.]br|sigaa[.]ufal[.]br)/[^ ]+$')))));
    allow update, delete: if false;
  }
  match /reviews/{t} {
    allow read: if presentationsEnabled() && (portalAdmin() || pStaff(c, a));
    allow create, update: if presentationsEnabled() && (portalAdmin() || (
      pStaff(c, a) && (request.method == 'create' || resource.data.confirmed == false)
      && request.resource.data.keys().hasOnly(['grade','note','reviewedBy','reviewedAt','confirmed'])
      && pScore(request.resource.data.grade) && request.resource.data.note is string
      && request.resource.data.note.size() <= 3000 && request.resource.data.confirmed == false
      && request.resource.data.reviewedAt == request.time && request.resource.data.reviewedBy == request.auth.uid
      && exists(/databases/$(database)/documents/portalV2Classes/$(c)/presentationActivities/$(a)/submissions/$(t))
    ));
    allow delete: if false;
  }
  match /audit/{id} {
    allow read: if presentationsEnabled() && portalAdmin();
    allow create: if presentationsEnabled() && portalAdmin()
      && request.resource.data.author == request.auth.uid && request.resource.data.at == request.time;
    allow update, delete: if false;
  }
}
match /portalV2Classes/{c}/presentationLive/{view} {
  allow get: if presentationsEnabled() && (portalAdmin() || (
    (view == 'projection' && portalProjector(c)) || (view == 'current' && portalMember(c))));
  allow create: if presentationsEnabled() && portalAdmin() && view in ['current','projection'];
  allow update: if presentationsEnabled() && portalAdmin() && view in ['current','projection']
    && (request.resource.data.get('transition','') != 'expire'
      || (resource.data.phase == 'present' && request.time >= resource.data.openedAt + duration.value(resource.data.seconds,'s'))
      || (resource.data.phase == 'rating' && request.time >= resource.data.openedAt + duration.value(resource.data.ratingSeconds,'s')));
  allow delete: if false;
}
match /portalV2Classes/{c}/presentationSessions/{s} {
  allow read, create: if presentationsEnabled() && portalAdmin();
  allow update, delete: if false;
}
match /portalV2Classes/{c}/presentationRounds/{r} {
  allow read, create: if presentationsEnabled() && portalAdmin();
  allow update, delete: if false;
  match /votes/{u} {
    function activeVote() {
      let d = get(/databases/$(database)/documents/portalV2Classes/$(c)/presentationLive/current).data;
      let round = get(/databases/$(database)/documents/portalV2Classes/$(c)/presentationRounds/$(r)).data;
      return d.phase == 'rating' && d.peer == true && d.activityId == round.activityId
        && d.roundId == r && d.sessionId == round.sessionId && d.topicId == round.topicId
        && request.time >= round.openedAt && request.time < round.openedAt + duration.value(round.seconds,'s')
        && get(pActivity(c, round.activityId)).data.published == true
            && (!exists(pClaim(c, round.activityId, request.auth.uid))
              || get(pClaim(c, round.activityId, request.auth.uid)).data.topicId != round.topicId);
    }
    allow get: if presentationsEnabled() && (portalAdmin() || (portalMember(c) && u == request.auth.uid));
    allow list: if presentationsEnabled() && portalAdmin();
    allow create: if presentationsEnabled() && portalMember(c) && u == request.auth.uid && activeVote()
      && request.resource.data.keys().hasOnly(['score','at']) && request.resource.data.score is int
      && pScore(request.resource.data.score) && request.resource.data.at == request.time;
    allow update, delete: if false;
  }
}
