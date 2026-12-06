const fs = require('node:fs')
const path = require('node:path')

const PACKAGE_DIRECTORY = /^(src\/plugins|src\/themes\/code)\/([a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/
const ENTRY_SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/

function directoryPath(file) {
    if (!fs.lstatSync(file).isDirectory()) throw new Error('Package directory is not an ordinary directory')
    return file
}

function existingPath(file) {
    try { return fs.lstatSync(file) }
    catch (error) {
        if (error.code === 'ENOENT') return null
        throw error
    }
}

function walkOrdinaryTree(directory, visitFile, prefix = []) {
    for (const name of fs.readdirSync(directory)) {
        const absolute = path.join(directory, name)
        const entry = fs.lstatSync(absolute)
        const relative = [...prefix, name]
        if (entry.isDirectory()) walkOrdinaryTree(absolute, visitFile, relative)
        else if (entry.isFile()) visitFile(absolute, relative, entry)
        else throw new Error('Package tree contains a symbolic link or special file')
    }
}

function verifyMaterializedPackage(workRoot, inputRoot, directory) {
    if (!PACKAGE_DIRECTORY.test(directory)) throw new Error('Invalid sealed package directory')
    const work = directoryPath(path.resolve(workRoot))
    const source = directory.split('/').reduce((base, segment) => directoryPath(path.join(base, segment)), work)
    const expected = new Map()
    walkOrdinaryTree(directoryPath(path.resolve(inputRoot)), (file, segments) => expected.set(segments.join('/'), fs.readFileSync(file)))
    walkOrdinaryTree(source, (file, segments, stat) => {
        const key = segments.join('/')
        const bytes = expected.get(key)
        if (!bytes || bytes.length !== stat.size || stat.nlink !== 1 || !bytes.equals(fs.readFileSync(file))) {
            throw new Error('Built source differs from the reviewed package')
        }
        expected.delete(key)
    })
    if (expected.size) throw new Error('Built source is missing reviewed package files')
}

function materializePackage(workRoot, inputRoot, directory) {
    const match = typeof directory === 'string' && PACKAGE_DIRECTORY.exec(directory)
    if (!match || match[0] !== directory) throw new Error('Package destination is outside the canonical source tree')
    const [, parent, id] = match
    const work = fs.realpathSync(directoryPath(path.resolve(workRoot)))
    const input = fs.realpathSync(directoryPath(path.resolve(inputRoot)))
    if (input === work || input.startsWith(work + path.sep) || work.startsWith(input + path.sep)) {
        throw new Error('Package input and work roots must be disjoint')
    }
    const destinationParent = parent.split('/').reduce((base, segment) => directoryPath(path.join(base, segment)), work)
    const destination = path.join(destinationParent, id)
    const original = existingPath(destination)
    if (original) {
        directoryPath(destination)
        walkOrdinaryTree(destination, () => {})
    }

    // The host mounts the input read-only. Package code has not been run at this point.
    const files = []
    walkOrdinaryTree(input, (absolute, segments, entry) => {
        if (segments.length > 6 || segments.join('/').length > 160 || !segments.every(name => ENTRY_SEGMENT.test(name))
            || entry.nlink !== 1) throw new Error('Package entry does not have an ordinary path')
        files.push({ absolute, segments })
    })
    const manifestFile = files.find(file => file.segments.length === 1 && file.segments[0] === 'manifest.json')
    const manifest = manifestFile && JSON.parse(fs.readFileSync(manifestFile.absolute, 'utf8'))
    const kind = parent === 'src/plugins' ? 'plugin' : 'theme'
    if (manifest?.id !== id || manifest.kind !== kind || manifest.runtime !== 'code') {
        throw new Error('Package manifest does not match the canonical destination')
    }

    const stage = fs.mkdtempSync(path.join(destinationParent, '.package-build-'))
    const next = path.join(stage, 'source')
    const previous = path.join(stage, 'previous')
    let recoverable = false
    try {
        fs.mkdirSync(next)
        for (const file of files) {
            const target = path.join(next, ...file.segments)
            fs.mkdirSync(path.dirname(target), { recursive: true })
            fs.copyFileSync(file.absolute, target, fs.constants.COPYFILE_EXCL)
        }
        if (original) {
            fs.renameSync(destination, previous)
            recoverable = true
        }
        try {
            fs.renameSync(next, destination)
        } catch (error) {
            if (recoverable) {
                fs.renameSync(previous, destination)
                recoverable = false
            }
            throw error
        }
        recoverable = false
    } finally {
        if (!recoverable) fs.rmSync(stage, { recursive: true, force: true })
    }
}

if (require.main === module) {
    try {
        if (process.argv.length !== 3 || typeof process.getuid !== 'function' || process.getuid() === 0) {
            throw new Error('Package materialization requires one destination and a non-root Linux user')
        }
        materializePackage('/work', '/manifest/package', process.argv[2])
    } catch (error) {
        console.error('Package materialization refused:', error.message)
        process.exitCode = 1
    }
}

module.exports = { materializePackage, verifyMaterializedPackage }
