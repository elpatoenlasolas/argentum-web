import Account from './models/Account';

export class AccountService {
  findById(id: string) {
    return Account.findOne({ _id: id }).lean();
  }
  findByName(name: string) {
    return Account.findOne({ nameSanitized: name.toLowerCase() }).lean();
  }
  findByEmail(email: string) {
    return Account.findOne({ email }).lean();
  }
  create(data: { name: string; nameSanitized: string; email: string; password: string }) {
    return new Account(data).save();
  }
}
