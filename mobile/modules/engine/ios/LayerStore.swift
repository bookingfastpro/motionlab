import Foundation
import CryptoKit

// Appels sérialisés hors du thread d'affichage. Aucun texte du projet dans l'index.
// Les noms sont relatifs, car iOS peut déplacer le conteneur après une mise à jour.
final class LayerStore {
    private struct Entry: Codable {
        let name: String
        let frames: [Int]
        let bytes: Int
        var used: Date
    }
    private var entries = [String:Entry]()
    private var opened = false
    private let fm = FileManager.default
    private let budget = 256 * 1024 * 1024
    private var size = 0
    private var hits = Set<String>()
    private lazy var folder = fm.urls(for:.cachesDirectory,in:.userDomainMask)[0].appendingPathComponent("motion-graphics",isDirectory:true)
    private var index: URL { folder.appendingPathComponent("layers-v1.json") }
    private func digest(_ key:String) -> String {
        SHA256.hash(data:Data(key.utf8)).map { String(format:"%02x",$0) }.joined()
    }
    private func valid(_ name:String) -> Bool {
        name.range(of:"^(overlay-cache-[a-z0-9]+|grade-cache-[a-z0-9]+[.]bin|source-cache-[a-z0-9]+[.](wav|mp4))$",options:.regularExpression) != nil
    }
    private func save() {
        try? JSONEncoder().encode(entries).write(to:index,options:.atomic)
    }
    private func open() {
        guard !opened else { return }
        opened = true
        if let data=try? Data(contentsOf:index), let records=try? JSONDecoder().decode([String:Entry].self,from:data) {
            entries=records.filter { valid($0.value.name) && $0.value.bytes > 0 && $0.value.bytes <= budget }
        }
        // Au premier accès uniquement, récupérer les fichiers orphelins d'un arrêt brutal.
        let names=Set(entries.values.map { $0.name })
        for file in (try? fm.contentsOfDirectory(atPath:folder.path)) ?? [] {
            let base=file.hasSuffix(".png") ? String(file.prefix(while:{ $0 != "." })) : file
            guard !names.contains(base),valid(base) else { continue }
            try? fm.removeItem(at:folder.appendingPathComponent(file))
        }
        size=entries.values.reduce(0){ $0+$1.bytes }
    }
    private func url(_ entry:Entry,_ i:Int) -> URL {
        if !entry.name.hasPrefix("overlay-") { return folder.appendingPathComponent(entry.name) }
        return folder.appendingPathComponent(entry.name+(i==0 ? "" : ".\(i)")+".png")
    }
    func lookup(_ keys:[String]) -> [String] {
        open()
        var changed=false
        let names=keys.map { key -> String in
            let hash=digest(key)
            guard var entry=entries[hash],entry.frames.first==0 else { return "" }
            // Contrôler aussi les images intermédiaires après une purge partielle du cache.
            guard entry.frames.allSatisfy({ fm.fileExists(atPath:url(entry,$0).path) }) else { return "" }
            if hits.contains(hash) { return entry.name }
            hits.insert(hash)
            entry.used=Date()
            entries[hash]=entry
            changed=true
            return entry.name
        }
        if changed { save() }
        return names
    }
    func keep(_ key:String,_ name:String,_ frames:[Int],_ bytes:Int) -> Bool {
        open()
        guard valid(name),frames.first==0,bytes>0,bytes<=budget else { return false }
        let hash=digest(key)
        let entry=Entry(name:name,frames:frames,bytes:bytes,used:Date())
        guard fm.fileExists(atPath:url(entry,0).path) else { return false }
        // Ne jamais retirer une texture lue par un lecteur ou un export de cette session.
        if size+bytes>budget {
            for (id,entry) in entries.sorted(by:{ $0.value.used < $1.value.used }) where !hits.contains(id) {
                for i in entry.frames { try? fm.removeItem(at:url(entry,i)) }
                entries[id]=nil
                size-=entry.bytes
                if size+bytes<=budget { break }
            }
            save()
        }
        guard size+bytes<=budget else { return false }
        if let old=entries[hash] { size-=old.bytes }
        entries[hash]=entry
        size+=bytes
        hits.insert(hash)
        save()
        return true
    }
}
