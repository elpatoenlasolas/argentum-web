import Character from './models/Character';

const CHAR_PREVIEW = { name: 1, level: 1, idHead: 1, idBody: 1, idShield: 1, idWeapon: 1, idHelmet: 1, idGenero: 1 };

export class CharacterService {
  getByAccount(accountId: string) {
    return Character.find({ idAccount: accountId }, CHAR_PREVIEW).lean();
  }
  getById(id: string) {
    return Character.findById(id).lean();
  }
  findByName(name: string) {
    // Escape regex special characters to prevent ReDoS attacks
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return Character.findOne({ name: new RegExp(`^${escapedName}$`, 'i') }).lean();
  }
  create(data: Record<string, unknown>) {
    return new Character(data).save();
  }
  update(id: string, data: Record<string, unknown>) {
    return Character.findByIdAndUpdate(id, { $set: data }, { new: true }).exec();
  }
  delete(id: string, accountId: string) {
    return Character.findOneAndDelete({ _id: id, idAccount: accountId }).exec();
  }
  getRanking() {
    return Character.find(
      { privileges: 0 },
      { name: 1, level: 1, idHead: 1, idHelmet: 1, idBody: 1, idClase: 1, criminal: 1,
        idLastHead: 1, idLastBody: 1, idRaza: 1, ciudadanosMatados: 1, criminalesMatados: 1, dead: 1 }
    ).sort({ level: -1 }).limit(50).lean();
  }
}
