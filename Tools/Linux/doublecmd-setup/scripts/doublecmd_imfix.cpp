// Split multi-character QInputMethodEvent commits for Lazarus LCL-Qt5 apps
// (such as Double Commander) whose TQtWidget.SlotKey truncates commitString
// through TUTF8Char = string[7] (max 7 UTF-8 bytes = 2 Chinese characters).

#ifndef _GNU_SOURCE
#define _GNU_SOURCE
#endif

#include <dlfcn.h>
#include <stdlib.h>
#include <string.h>

#include <string>
#include <vector>

#include <QtCore/QCoreApplication>
#include <QtCore/QEvent>
#include <QtCore/QPointer>
#include <QtCore/QString>
#include <QtCore/QVector>
#include <QtGui/QInputMethodEvent>

namespace {

constexpr int kLclUtf8CharMaxBytes = 7;
constexpr const char *kSendEventSym = "_ZN16QCoreApplication9sendEventEP7QObjectP6QEvent";

using SendEventFn = bool (*)(QObject *, QEvent *);

SendEventFn resolve_real_send_event() {
    static SendEventFn real_fn = nullptr;
    if (!real_fn) {
        real_fn = reinterpret_cast<SendEventFn>(dlvsym(RTLD_NEXT, kSendEventSym, "Qt_5"));
        if (!real_fn) {
            real_fn = reinterpret_cast<SendEventFn>(dlsym(RTLD_NEXT, kSendEventSym));
        }
    }
    return real_fn;
}

// Strip this library from LD_PRELOAD immediately so child processes spawned by
// Double Commander (terminals, editors, viewers, xdg-open) never inherit it.
__attribute__((constructor))
void strip_self_from_ld_preload() {
    Dl_info info{};
    if (!dladdr(reinterpret_cast<void *>(&strip_self_from_ld_preload), &info) || !info.dli_fname) {
        return;
    }
    const char *self_path = info.dli_fname;
    const char *self_base = strrchr(self_path, '/');
    self_base = self_base ? (self_base + 1) : self_path;

    const char *cur = getenv("LD_PRELOAD");
    if (!cur || !*cur) {
        return;
    }

    std::string input(cur);
    std::vector<std::string> kept;
    size_t pos = 0;
    while (pos < input.size()) {
        while (pos < input.size() && (input[pos] == ':' || input[pos] == ' ')) {
            ++pos;
        }
        size_t end = pos;
        while (end < input.size() && input[end] != ':' && input[end] != ' ') {
            ++end;
        }
        if (end > pos) {
            std::string item = input.substr(pos, end - pos);
            const char *item_base = strrchr(item.c_str(), '/');
            item_base = item_base ? (item_base + 1) : item.c_str();
            if (item != self_path && strcmp(item_base, self_base) != 0) {
                kept.push_back(item);
            }
        }
        pos = end;
    }

    if (kept.empty()) {
        unsetenv("LD_PRELOAD");
    } else {
        std::string joined;
        for (size_t i = 0; i < kept.size(); ++i) {
            if (i > 0) {
                joined.push_back(':');
            }
            joined += kept[i];
        }
        setenv("LD_PRELOAD", joined.c_str(), 1);
    }
}

}  // namespace

bool QCoreApplication::sendEvent(QObject *receiver, QEvent *event) {
    SendEventFn real_fn = resolve_real_send_event();
    if (!real_fn) {
        return false;
    }

    static thread_local bool in_split = false;
    if (in_split || !receiver || !event || event->type() != QEvent::InputMethod) {
        return real_fn(receiver, event);
    }

    auto *ime = static_cast<QInputMethodEvent *>(event);
    const QString commit = ime->commitString();
    if (commit.isEmpty() || commit.toUtf8().size() <= kLclUtf8CharMaxBytes) {
        return real_fn(receiver, event);
    }

    QVector<QString> chunks;
    chunks.reserve(commit.size());
    for (int i = 0; i < commit.size();) {
        const int step =
            (commit.at(i).isHighSurrogate() && i + 1 < commit.size() &&
             commit.at(i + 1).isLowSurrogate())
                ? 2
                : 1;
        chunks.append(commit.mid(i, step));
        i += step;
    }

    if (chunks.size() <= 1) {
        return real_fn(receiver, event);
    }

    QPointer<QObject> guard(receiver);
    const QString preedit = ime->preeditString();
    const QList<QInputMethodEvent::Attribute> attrs = ime->attributes();
    const int repl_start = ime->replacementStart();
    const int repl_len = ime->replacementLength();

    in_split = true;
    bool result = false;
    bool any_accepted = false;

    for (int idx = 0; idx < chunks.size(); ++idx) {
        if (guard.isNull()) {
            break;
        }
        const bool is_first = (idx == 0);
        const bool is_last = (idx == chunks.size() - 1);

        QInputMethodEvent sub =
            is_last ? QInputMethodEvent(preedit, attrs) : QInputMethodEvent();
        sub.setCommitString(
            chunks.at(idx),
            is_first ? repl_start : 0,
            is_first ? repl_len : 0);

        result = real_fn(guard.data(), &sub);
        if (sub.isAccepted()) {
            any_accepted = true;
        }
    }

    in_split = false;
    event->setAccepted(any_accepted);
    return result;
}
