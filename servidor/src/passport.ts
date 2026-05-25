import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import bcrypt from 'bcryptjs';
import { AccountService } from './db/AccountService';

const accountService = new AccountService();

passport.use(
  new LocalStrategy(
    { usernameField: 'name', passwordField: 'password' },
    async (name, password, done) => {
      try {
        const user = await accountService.findByName(name) as any;
        if (!user || !bcrypt.compareSync(password, user.password)) {
          return done(null, { error: true, message: 'Usuario o contraseña incorrectos.' });
        }
        return done(null, {
          accountId:     String(user._id),
          name:          user.name,
          nameSanitized: user.nameSanitized,
          email:         user.email,
        });
      } catch (err) {
        return done(err);
      }
    }
  )
);

passport.serializeUser((user: any, done) => done(null, user));
passport.deserializeUser((user: any, done) => done(null, user));

export default passport;
